#!/usr/bin/env bash
# =============================================================================
# LABORATORIO P0.2 — Levanta el entorno completo de preproducción aislado.
#
# Servicios (todos efímeros, ninguno conectado a producción):
#   labp02-pg      PostgreSQL 16 aislado con la cadena real de migraciones.
#   labp02-pgrst   PostgREST real apuntando al PG del laboratorio.
#   labp02-imap    Dovecot con TLS autofirmado de laboratorio (puerto 14993).
#   gateway (Deno) /rest/v1→PostgREST, /storage/v1→double documentado (:13001)
#   edge (Deno)    poll-imap-tickets real (:8000) con env del laboratorio.
#
# Todos los secretos se generan en cada arranque en
# /tmp/opencode/lab-p02/runtime/ (fuera del repositorio).
#
# Uso: bash scripts/lab-p02/up.sh [--sin-esquema]
# =============================================================================
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DENO="${DENO:-/tmp/opencode/deno/bin/deno}"
RUNTIME=/tmp/opencode/lab-p02/runtime
RED=labp02-net
PUERTO_IMAP=14993
PUERTO_PGRST=13000
PUERTO_GATEWAY=13001

command -v openssl >/dev/null || { echo "ERROR: openssl requerido" >&2; exit 1; }
[ -x "$DENO" ] || { echo "ERROR: deno no encontrado en $DENO (ver FASE 8)" >&2; exit 1; }

mkdir -p "$RUNTIME"

# ── Secretos efímeros de este arranque ───────────────────────────────────────
JWT_SECRET="$(openssl rand -base64 32)"
RESEND_WEBHOOK_SECRET="whsec_$(openssl rand -base64 24 | tr -d '/+=')"
SERVICE_KEY="$(node "$RAIZ/scripts/lab-p02/jwt-lab.mjs" "$JWT_SECRET" service_role)"
ANON_KEY="$(node "$RAIZ/scripts/lab-p02/jwt-lab.mjs" "$JWT_SECRET" anon)"
ADMIN_JWT="$(node "$RAIZ/scripts/lab-p02/jwt-lab.mjs" "$JWT_SECRET" authenticated 11111111-1111-1111-1111-111111111111)"
cat > "$RUNTIME/lab.env" <<EOF
SUPABASE_URL=http://127.0.0.1:${PUERTO_GATEWAY}
SUPABASE_SERVICE_ROLE_KEY=${SERVICE_KEY}
SUPABASE_ANON_KEY=${ANON_KEY}
JWT_SECRET=${JWT_SECRET}
RESEND_WEBHOOK_SECRET=${RESEND_WEBHOOK_SECRET}
ADMIN_JWT=${ADMIN_JWT}
IMAP_HOST=127.0.0.1
IMAP_PORT=${PUERTO_IMAP}
IMAP_USERNAME=lab
IMAP_PASSWORD=lab-imap-p02
PORT_EDGE=8000
PUERTO_GATEWAY=${PUERTO_GATEWAY}
PUERTO_PGRST=${PUERTO_PGRST}
EOF

# ── Limpieza de arranques previos ────────────────────────────────────────────
pkill -f "lab-p02/lab-gateway.ts" 2>/dev/null || true
pkill -f "functions/poll-imap-tickets" 2>/dev/null || true
pkill -f "functions/receive-ticket-email" 2>/dev/null || true
for c in labp02-pgrst labp02-imap labp02-pg; do
  docker rm -f "$c" >/dev/null 2>&1 || true
done
docker network create "$RED" >/dev/null 2>&1 || true

# ── 1) PostgreSQL aislado + esquema real ─────────────────────────────────────
docker run -d --rm --name labp02-pg --network "$RED" \
  -v "${RAIZ}/supabase/migrations:/migrations:ro" \
  -v "${RAIZ}/scripts/lab-p02:/lab:ro" \
  -e POSTGRES_PASSWORD=labp02 \
  postgres:16-alpine >/dev/null
until docker exec labp02-pg pg_isready -U postgres -q >/dev/null 2>&1; do sleep 0.3; done
docker exec labp02-pg psql -U postgres -c "CREATE DATABASE imap_lab;" >/dev/null

if [ "${1:-}" != "--sin-esquema" ]; then
  bash "$RAIZ/scripts/lab-p02/apply-schema.sh" labp02-pg imap_lab >/dev/null
  echo "==> Esquema real aplicado al PostgreSQL del laboratorio"
fi

# ── 2) PostgREST real ────────────────────────────────────────────────────────
docker run -d --rm --name labp02-pgrst --network "$RED" \
  -p 127.0.0.1:${PUERTO_PGRST}:3000 \
  -e PGRST_DB_URI="postgres://authenticator:lab-p02-authenticator@labp02-pg:5432/imap_lab" \
  -e PGRST_DB_SCHEMAS=public \
  -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET="$JWT_SECRET" \
  -e PGRST_DB_CONFIG=true \
  postgrest/postgrest:v12.2.3 >/dev/null
until curl -sf "http://127.0.0.1:${PUERTO_PGRST}/" >/dev/null 2>&1; do sleep 0.3; done
echo "==> PostgREST real operativo en :${PUERTO_PGRST}"

# ── 3) Certificados TLS de laboratorio (CA + servidor firmado) ───────────────
mkdir -p "$RUNTIME/certs"
if [ ! -f "$RUNTIME/certs/ca.key" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -keyout "$RUNTIME/certs/ca.key" \
    -out "$RUNTIME/certs/ca.crt" -days 2 -subj "/CN=Laboratorio P02 CA" >/dev/null 2>&1
  openssl req -newkey rsa:2048 -nodes -keyout "$RUNTIME/certs/server.key" \
    -out "$RUNTIME/certs/server.csr" -subj "/CN=labp02-imap" >/dev/null 2>&1
  cat > "$RUNTIME/certs/san.cnf" <<'EOF'
subjectAltName = IP:127.0.0.1, DNS:localhost, DNS:labp02-imap
extendedKeyUsage = serverAuth
EOF
  openssl x509 -req -in "$RUNTIME/certs/server.csr" -CA "$RUNTIME/certs/ca.crt" \
    -CAkey "$RUNTIME/certs/ca.key" -CAcreateserial -out "$RUNTIME/certs/server.crt" \
    -days 2 -extfile "$RUNTIME/certs/san.cnf" >/dev/null 2>&1
fi

# ── 4) Dovecot (IMAP de laboratorio) ──────────────────────────────────────────
# El Maildir se prepara en el HOST antes del montaje (así el punto de montaje
# pertenece al usuario del laboratorio y no a root).
MAILDIR=/tmp/opencode/lab-p02/maildir
mkdir -p "$MAILDIR/new" "$MAILDIR/cur" "$MAILDIR/tmp"
# Sin --rm: la FASE 7 detiene/reanuda el contenedor para alterar el uidlist
# (cambio de UIDVALIDITY); con --rm el stop lo eliminaría.
docker run -d --name labp02-imap --network "$RED" \
  -p 127.0.0.1:${PUERTO_IMAP}:993 \
  -v "$RUNTIME/certs:/etc/dovecot/certs:ro" \
  -v "$MAILDIR:/var/mail/lab/Maildir" \
  labp02-imap >/dev/null
# Permisos cruzados host↔contenedor: dueño=usuario del host (inyección de
# .eml) y grupo=5000 (Dovecot) con setgid, para que ambos puedan escribir.
docker exec labp02-imap sh -c \
  "chown -R 1000:5000 /var/mail/lab/Maildir && chmod 2775 /var/mail/lab/Maildir /var/mail/lab/Maildir/new /var/mail/lab/Maildir/cur /var/mail/lab/Maildir/tmp"
until docker exec labp02-imap doveadm auth test lab lab-imap-p02 >/dev/null 2>&1; do
  sleep 0.3
done
echo "==> Dovecot de laboratorio operativo en 127.0.0.1:${PUERTO_IMAP}"

# ── 5) Gateway de laboratorio (Deno) ─────────────────────────────────────────
( cd "$RAIZ" && DENO_CERT="$RUNTIME/certs/ca.crt" nohup "$DENO" run -A \
    scripts/lab-p02/lab-gateway.ts "$PUERTO_GATEWAY" "http://127.0.0.1:${PUERTO_PGRST}" \
    > "$RUNTIME/gateway.log" 2>&1 & )
until curl -sf "http://127.0.0.1:${PUERTO_GATEWAY}/rest/v1/" >/dev/null 2>&1; do sleep 0.2; done
echo "==> Gateway de laboratorio en :${PUERTO_GATEWAY} (rest→PostgREST, storage→double)"

# ── 6) Edge Functions reales en contenedores (puerto 8000 propio del lab) ────
# El serve() de std@0.190 fija el puerto 8000 y el host ya lo ocupa otro
# servicio ajeno; el laboratorio aísla cada Edge en su propio contenedor con
# red docker dedicada (donde 8000 es suyo) y lo publica en 127.0.0.1.
GATEWAY_IP="$(docker network inspect "$RED" -f '{{(index .IPAM.Config 0).Gateway}}')"
cat >> "$RUNTIME/lab.env" <<EOF
PUERTO_EDGE=18000
PUERTO_WEBHOOK=18001
GATEWAY_IP=${GATEWAY_IP}
EOF

mkdir -p /tmp/opencode/lab-p02/deno-cache
docker run -d --name labp02-edge --network "$RED" \
  -p 127.0.0.1:18000:8000 \
  -v "${RAIZ}":/app:ro -w /app \
  -v "$RUNTIME/certs":/certs:ro \
  -v /tmp/opencode/lab-p02/deno-cache:/deno-dir \
  -e DENO_DIR=/deno-dir \
  -e DENO_CERT=/certs/ca.crt \
  -e SUPABASE_URL="http://${GATEWAY_IP}:${PUERTO_GATEWAY}" \
  -e SUPABASE_SERVICE_ROLE_KEY="$SERVICE_KEY" \
  -e SUPABASE_ANON_KEY="$ANON_KEY" \
  -e IMAP_HOST=labp02-imap -e IMAP_PORT=993 \
  -e IMAP_USERNAME=lab -e IMAP_PASSWORD=lab-imap-p02 \
  denoland/deno:latest run -A supabase/functions/poll-imap-tickets/index.ts >/dev/null
until curl -s -o /dev/null -X POST http://127.0.0.1:18000/; do sleep 0.3; done
echo "==> Edge poll-imap-tickets real (Deno en contenedor) en 127.0.0.1:18000"

# Webhook Resend: creado detenido; los escenarios lo arrancan/paran por fase.
docker create --name labp02-webhook --network "$RED" \
  -p 127.0.0.1:18001:8000 \
  -v "${RAIZ}":/app:ro -w /app \
  -v /tmp/opencode/lab-p02/deno-cache:/deno-dir \
  -e DENO_DIR=/deno-dir \
  -e SUPABASE_URL="http://${GATEWAY_IP}:${PUERTO_GATEWAY}" \
  -e SUPABASE_SERVICE_ROLE_KEY="$SERVICE_KEY" \
  -e SUPABASE_ANON_KEY="$ANON_KEY" \
  -e RESEND_WEBHOOK_SECRET="$RESEND_WEBHOOK_SECRET" \
  -e SYSTEM_EMAILS="soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx" \
  -e OPENROUTER_API_KEY="" \
  denoland/deno:latest run -A supabase/functions/receive-ticket-email/index.ts >/dev/null
echo "==> Edge receive-ticket-email (webhook) creado, detenido (127.0.0.1:18001)"

echo
echo "Laboratorio P0.2 levantado. Secretos efímeros en $RUNTIME/lab.env"

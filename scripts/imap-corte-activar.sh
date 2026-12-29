#!/usr/bin/env bash
# ============================================================================
# Activación del corte IMAP — identidad y ejecución (P0.8)
#
# - Toma SUPABASE_SERVICE_ROLE_KEY y SUPABASE_ANON_KEY del entorno; si faltan,
#   los obtiene del CLI de Supabase ya autenticado (proyecto canónico).
# - Para la identidad admin/owner:
#     * usa IMAP_ADMIN_ACCESS_TOKEN si está definido; o
#     * con IMAP_ADMIN_EMAIL solicita el código OTP por la función
#       auth-request-code (flujo real de la app, sin contraseña) y lo pide
#       interactivamente; o si hay IMAP_ADMIN_PASSWORD usa grant_type=password.
#     * si no hay email, lo solicita (default eavalos@komanda.mx).
# - Nunca imprime contraseñas ni tokens.
# - Llama a scripts/imap-corte-activar.mjs (observación cold -> corte por fecha
#   de hoy -> autorización admin -> aplicación con token de un solo uso).
#
# Uso:
#   bash scripts/imap-corte-activar.sh
#   IMAP_CUTOFF_DATE=2026-12-28 bash scripts/imap-corte-activar.sh
# ============================================================================
set -euo pipefail

cd "$(dirname "$0")/.."
PROJECT_REF="rpcivoqkuwwkyfmqprcz"
export SUPABASE_URL="${SUPABASE_URL:-https://${PROJECT_REF}.supabase.co}"

leer_clave() {
  # $1 = id (anon|service_role)
  python3 -c '
import sys, json
clave = ""
for line in sys.stdin:
    line = line.strip()
    if line.startswith("{"):
        try:
            d = json.loads(line)
        except Exception:
            continue
        for k in d.get("keys", []):
            if k.get("id") == sys.argv[1] and k.get("type") == "legacy":
                clave = k.get("api_key", "")
                break
print(clave)
' "$1"
}

if [[ -z "${SUPABASE_SERVICE_ROLE_KEY:-}" || -z "${SUPABASE_ANON_KEY:-}" ]]; then
  if ! command -v supabase >/dev/null 2>&1; then
    echo "ERROR: faltan SUPABASE_SERVICE_ROLE_KEY / SUPABASE_ANON_KEY y no hay CLI 'supabase'." >&2
    exit 1
  fi
  claves="$(supabase projects api-keys --project-ref "$PROJECT_REF" 2>/dev/null || true)"
  if [[ -z "${SUPABASE_SERVICE_ROLE_KEY:-}" ]]; then
    SUPABASE_SERVICE_ROLE_KEY="$(printf '%s\n' "$claves" | leer_clave service_role)"
  fi
  if [[ -z "${SUPABASE_ANON_KEY:-}" ]]; then
    SUPABASE_ANON_KEY="$(printf '%s\n' "$claves" | leer_clave anon)"
  fi
  if [[ -z "$SUPABASE_SERVICE_ROLE_KEY" || -z "$SUPABASE_ANON_KEY" ]]; then
    echo "ERROR: no se pudieron obtener las claves del proyecto desde el CLI." >&2
    exit 1
  fi
fi
export SUPABASE_SERVICE_ROLE_KEY SUPABASE_ANON_KEY

if [[ -z "${IMAP_ADMIN_ACCESS_TOKEN:-}" ]]; then
  if [[ -z "${IMAP_ADMIN_EMAIL:-}" ]]; then
    read -r -p "Email del owner/admin [eavalos@komanda.mx]: " correo
    IMAP_ADMIN_EMAIL="${correo:-eavalos@komanda.mx}"
  fi
  export IMAP_ADMIN_EMAIL
fi

node scripts/imap-corte-activar.mjs

#!/usr/bin/env bash
# =============================================================================
# Pruebas de aceptación de la política de adjuntos en PostgreSQL AISLADO.
#
# - Contenedor efímero postgres:16-alpine, SIN puertos publicados (solo docker
#   exec), destruido al terminar (trap). Cero conexión a producción.
# - Aplica el stub de esquema, el ESTADO PREVIO real de las políticas (donde el
#   bypass queda demostrado) y la MIGRACIÓN REAL de la ETAPA 3.4:
#     20261228120000_cerrar_escritura_directa_adjuntos.sql
# - Ejecuta tests/sql/adjuntos/20_acceptance.sql (ON_ERROR_STOP=1: cualquier
#   aserción fallida aborta con exit != 0).
#
# Uso: bash scripts/test-adjuntos-aislado.sh
# =============================================================================
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="postgres:16-alpine"
NAME="adjuntos-34-$$"
DB="adjuntos_p034"

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: docker no está disponible." >&2
  exit 1
fi

echo "==> Contenedor efímero ${NAME} (imagen ${IMAGE}, sin puertos expuestos)"
docker run -d --rm --name "$NAME" \
  -v "${RAIZ}/supabase/migrations:/migrations:ro" \
  -v "${RAIZ}/tests/sql/adjuntos:/tests:ro" \
  -e POSTGRES_PASSWORD=aislado \
  "$IMAGE" >/dev/null

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "==> Esperando disponibilidad de PostgreSQL"
# `pg_isready` puede responder contra el servidor temporal de arranque, que
# después se reinicia: hay que esperar a que una conexión real funcione.
until docker exec "$NAME" psql -U postgres -d postgres -tAc "SELECT 1" >/dev/null 2>&1; do
  sleep 0.5
done

echo "==> Creando la base de pruebas"
for intento in 1 2 3 4 5; do
  if docker exec "$NAME" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
       -c "CREATE DATABASE ${DB};" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
docker exec "$NAME" psql -U postgres -d "$DB" -tAc "SELECT 1" >/dev/null

echo "==> Stub del esquema (storage, auth, helpers del portal)"
docker exec "$NAME" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
  -f /tests/00_stub_storage_schema.sql >/dev/null

echo "==> Estado previo de las políticas (demuestra el bypass)"
docker exec "$NAME" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
  -f /tests/10_politicas_previas.sql >/dev/null

echo "==> Migración real de la ETAPA 3.4"
docker exec "$NAME" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
  -f "/migrations/20261228120000_cerrar_escritura_directa_adjuntos.sql" >/dev/null

echo "==> Pruebas de aceptación (PostgreSQL aislado)"
docker exec "$NAME" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
  -f /tests/20_acceptance.sql

echo
echo "PASA: ETAPA 3.4 — el bypass de escritura directa al bucket está cerrado."

#!/usr/bin/env bash
# =============================================================================
# Pruebas de aceptación del mecanismo IMAP cutover en PostgreSQL AISLADO.
#
# - Contenedor efímero postgres:16-alpine, SIN puertos publicados (solo docker
#   exec), destruido al terminar (trap). Cero conexión a producción.
# - Aplica el stub de esquema y las migraciones IMAP REALES en orden:
#     20261224004703_imap_recepcion_persistencia.sql
#     20261224203004_imap_cutover_authorizations.sql
#     20261224203005_imap_cutover_p01_correcciones.sql
# - Ejecuta tests/sql/imap-cutover/20_acceptance.sql (ON_ERROR_STOP=1:
#   cualquier aserción fallida aborta con exit != 0).
#
# Uso: bash scripts/test-imap-cutover-isolated.sh
# =============================================================================
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="postgres:16-alpine"
NAME="imap-cutover-p01-$$"
DB="imap_cutover_p01"

if ! command -v docker >/dev/null 2>&1; then
  echo "ERROR: docker no está disponible." >&2
  exit 1
fi

echo "==> Contenedor efímero ${NAME} (imagen ${IMAGE}, sin puertos expuestos)"
docker run -d --rm --name "$NAME" \
  -v "${RAIZ}/supabase/migrations:/migrations:ro" \
  -v "${RAIZ}/tests/sql/imap-cutover:/tests:ro" \
  -e POSTGRES_PASSWORD=aislado \
  "$IMAGE" >/dev/null

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "==> Esperando disponibilidad de PostgreSQL"
until docker exec "$NAME" pg_isready -U postgres -q >/dev/null 2>&1; do
  sleep 0.3
done

docker exec "$NAME" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -c "CREATE DATABASE ${DB};" >/dev/null

echo "==> Stub del esquema de aplicación"
docker exec "$NAME" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
  -f /tests/00_stub_app_schema.sql >/dev/null

for migracion in \
  20261224004703_imap_recepcion_persistencia \
  20261224203004_imap_cutover_authorizations \
  20261224203005_imap_cutover_p01_correcciones
do
  echo "==> Migración: ${migracion}"
  docker exec "$NAME" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
    -f "/migrations/${migracion}.sql" >/dev/null
done

echo "==> Pruebas de aceptación (PostgreSQL aislado)"
docker exec "$NAME" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
  -f /tests/20_acceptance.sql

echo
echo "PASA: IMAP cutover P0.1 — escenarios de aceptación superados en PostgreSQL aislado."

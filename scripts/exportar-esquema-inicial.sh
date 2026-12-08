#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUTPUT_FILE="${ROOT_DIR}/supabase/bootstrap.sql"

if ! command -v supabase >/dev/null 2>&1; then
  echo "Error: instala la CLI de Supabase antes de continuar." >&2
  exit 1
fi

if ! supabase projects list >/dev/null 2>&1; then
  echo "Error: inicia sesión con 'supabase login' antes de exportar el esquema." >&2
  exit 1
fi

if ! grep -qE '^project_id = "[^"]+"$' "${ROOT_DIR}/supabase/config.toml"; then
  echo "Error: configura project_id en supabase/config.toml antes de continuar." >&2
  exit 1
fi

if grep -q 'project_id = "tu-proyecto"' "${ROOT_DIR}/supabase/config.toml"; then
  echo "Error: reemplaza 'tu-proyecto' por el ID del proyecto Supabase canónico." >&2
  exit 1
fi

PROJECT_ID="$(sed -nE 's/^project_id = "([^"]+)"$/\1/p' "${ROOT_DIR}/supabase/config.toml")"

if [[ -e "${OUTPUT_FILE}" ]]; then
  echo "Error: ${OUTPUT_FILE} ya existe; muévelo o elimínalo manualmente antes de sobrescribirlo." >&2
  exit 1
fi

cd "${ROOT_DIR}"
supabase link --project-ref "${PROJECT_ID}"
supabase db dump \
  --linked \
  --schema public,storage,extensions \
  --file "${OUTPUT_FILE}"

echo "Esquema inicial exportado en ${OUTPUT_FILE}"
echo "Revisa el SQL, prueba una restauración en un proyecto nuevo y luego súbelo al repositorio."

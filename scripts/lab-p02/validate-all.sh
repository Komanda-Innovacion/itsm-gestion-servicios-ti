#!/usr/bin/env bash
# =============================================================================
# LABORATORIO P0.2 — Validación integral completa y reproducible.
#
# Ejecuta, EN UNA SOLA CORRIDA con estado inicial limpio:
#   1. Derribo y re-levantamiento del laboratorio (esquema real, secretos
#      efímeros nuevos en cada corrida).
#   2. FASES 3–7 del plan: flujo completo, threading/dedup, adjuntos,
#      webhook Resend, cursores/cortes/seguridad.
#
# Evidencia:
#   - Salida TAP-like por escenario (PASA/FALLA/HALLAZGO).
#   - /tmp/opencode/lab-p02/runtime/resultados.json (detalle de cada prueba).
#   - Bitácoras de los servicios en /tmp/opencode/lab-p02/runtime/.
#
# Uso: bash scripts/lab-p02/validate-all.sh
# =============================================================================
set -euo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

echo "=== P0.2 — Levantamiento del laboratorio (estado limpio) ==="
bash "$RAIZ/scripts/lab-p02/down.sh" >/dev/null 2>&1 || true
rm -rf /tmp/opencode/lab-p02/maildir
bash "$RAIZ/scripts/lab-p02/up.sh"

echo
echo "=== P0.2 — Escenarios de validación integral (FASES 3–7) ==="
node "$RAIZ/scripts/lab-p02/scenarios.mjs"
ESTADO=$?

echo
if [ "$ESTADO" -eq 0 ]; then
  echo "P0.2: todas las fases y escenarios del laboratorio superados."
else
  echo "P0.2: hay escenarios con hallazgos o fallos; ver /tmp/opencode/lab-p02/runtime/resultados.json"
fi
exit "$ESTADO"

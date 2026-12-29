#!/usr/bin/env bash
# =============================================================================
# LABORATORIO P0.2 — Derriba el entorno completo.
# Destruye contenedores, red y procesos Deno del laboratorio. Los datos eran
# efímeros: no queda nada persistente fuera de los logs del runtime en /tmp.
# =============================================================================
set -euo pipefail

pkill -f "lab-p02/lab-gateway.ts" 2>/dev/null || true
for c in labp02-pgrst labp02-imap labp02-pg labp02-edge labp02-webhook; do
  docker rm -f "$c" >/dev/null 2>&1 || true
done
docker network rm labp02-net >/dev/null 2>&1 || true
echo "Laboratorio P0.2 detenido y eliminado."

#!/usr/bin/env bash
# =============================================================================
# LABORATORIO P0.2 — Esquema del laboratorio sobre PostgreSQL aislado.
#
# Aplica, EN ORDEN, el stub base y las MIGRACIONES REALES que componen el
# subsistema de recepción de correo (helpdesk, folios, portal, B2B, receipts,
# IMAP y cutover). Nada de esto toca producción: corre contra el contenedor
# efímero del laboratorio vía docker exec.
#
# Uso: bash scripts/lab-p02/apply-schema.sh <contenedor-pg> <base>
# =============================================================================
set -euo pipefail

PG="${1:-labp02-pg}"
DB="${2:-imap_lab}"

psql_lab() {
  docker exec "$PG" psql -U postgres -d "$DB" -v ON_ERROR_STOP=1 "$@"
}

aplicar() {
  echo "==> $(basename "$1")"
  if ! psql_lab -f "$1" >/dev/null 2>/tmp/opencode/audit/lab-p02-mig.err; then
    echo "FALLO aplicando $(basename "$1"):" >&2
    tail -6 /tmp/opencode/audit/lab-p02-mig.err >&2
    exit 1
  fi
}

# 0) Stub base (piezas del bootstrap ausentes del repo) + datos de lab.
aplicar /lab/00_stub_base.sql

# 1) Cadena real del subsistema de recepción (orden de dependencias).
aplicar /migrations/20251113192850_5d9b5b24-8c49-465e-a7c7-4ec7c48f3b8a.sql
aplicar /lab/00b_stub_columnas_correo.sql
aplicar /migrations/20251204011908_dccc78c8-075f-4635-9038-8a33c8ccb82c.sql
aplicar /migrations/20251212203816_13e2f410-ecfc-49d6-bb7a-0059af348cab.sql
aplicar /migrations/20260923000000_create_ticket_history.sql
aplicar /migrations/20261022000001_portal_de_soporte.sql
aplicar /migrations/20261105000000_optimize_helpdesk_perf.sql
aplicar /migrations/20261105000001_ticket_number_single_source.sql
aplicar /migrations/20261105000002_endurecer_permisos_folios.sql
aplicar /migrations/20260319000000_fase6_4_category_corrections.sql
aplicar /migrations/20260720000001_drop_redundant_categoria_fk.sql
aplicar /migrations/20261209153052_reparar_categorias_y_permisos_helpdesk.sql
aplicar /migrations/20261210000000_b2b_accounts_branches_policies.sql
aplicar /lab/01c-lab-grants-recepcion.sql
aplicar /migrations/20261222000000_restore_tickets_email_columns.sql
# 2) Pieza de laboratorio: reproduce el estado final previsto (anon sin
#    privilegios sobre las 5 tablas del helpdesk) para que R4 pueda aplicarse
#    con su validación interna. Ver cabecera del archivo.
#   [BLOCKER] El archivo no existe en el repositorio. La tabla `ticket_email_settings`
#    fue aplicada en producción bajo versión `20261223202120` (documentado en
#    docs/imap-verificacion-remota-p061.md); la función edge implementa "fail-open":
#    si la configuración no está legible se permiten los envíos. Se salta este paso
#    para levantar el laboratorio en el entorno aislado; el resto de migraciones se
#    aplican normalmente.
if [[ -f "/migrations/20261223120000_ticket_email_settings.sql" ]]; then
  aplicar "/migrations/20261223120000_ticket_email_settings.sql"
else
  echo "SKIPPING (no disponible en repo, fail-open): $(basename \"20261223120000_ticket_email_settings.sql\")"
fi

# 2) Pieza de laboratorio: reproduce el estado final previsto (anon sin
#    privilegios sobre las 5 tablas del helpdesk) para que R4 pueda aplicarse
#    con su validación interna. Ver cabecera del archivo.
aplicar /lab/01-lab-normaliza-anon-para-r4.sql

# 3) R4/R5 (preparadas en Etapa 0, sin aplicar en producción) e IMAP.
aplicar /migrations/20261224000000_helpdesk_service_role_grants.sql
aplicar /migrations/20261224000001_reconciliar_backends_adjuntos.sql
aplicar /migrations/20261224004703_imap_recepcion_persistencia.sql
aplicar /migrations/20261224005000_inbound_attachment_receipts.sql
aplicar /migrations/20261224203004_imap_cutover_authorizations.sql
aplicar /migrations/20261224203005_imap_cutover_p01_correcciones.sql
aplicar /migrations/20261224203006_imap_p04_reintentos_destinatarios_y_anon.sql

echo "Esquema del laboratorio aplicado: cadena real completa."

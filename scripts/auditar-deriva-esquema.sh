#!/usr/bin/env bash
# ============================================================================
# Auditoría de deriva de esquema ITSM (solo LECTURA)
#
# Compara las migraciones registradas en supabase_migrations.schema_migrations
# contra el esquema físico real y clasifica cada discrepancia:
#
#   A) DERIVA REAL   → el objeto se declaró en una migración pero no existe en
#                      el esquema, y pertenece a un módulo presente en esta base.
#   B) NO-ES-DERIVA  → el objeto pertenece a un módulo que nunca se migró a
#                      esta base (newsletter, maintenance, toner, endpoints…).
#
# Detalle de por qué existe: la base fue reemplazada por una restauración
# posterior a la aplicación de varias migraciones. El registro de migraciones
# dice "aplicada" pero el esquema no la refleja (caso R5:
# 20260922051053 y 20260922054930).
#
# Uso:
#   supabase inspect db ...   (con acceso a la BD)  o
#   psql "$DATABASE_URL" -f scripts/auditar-deriva-esquema.sql
#
# Este script NO modifica nada.
# ============================================================================
set -euo pipefail

: "${DATABASE_URL:?Define DATABASE_URL con la cadena de conexión de solo lectura}"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -X -q <<'SQL'
\pset pager off
\echo '===================================================================================='
\echo 'AUDITORÍA DE DERIVA DE ESQUEMA — ITSM (solo lectura)'
\echo '===================================================================================='

\echo ''
\echo '▸ RESUMEN DEL ESTADO'
SELECT
  (SELECT count(*) FROM supabase_migrations.schema_migrations)      AS migraciones_registradas,
  (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND c.relkind='r')                    AS tablas,
  (SELECT count(*) FROM pg_indexes WHERE schemaname='public')        AS indices,
  (SELECT count(*) FROM pg_constraint c JOIN pg_class cl ON cl.oid=c.conrelid
     JOIN pg_namespace n ON n.oid=cl.relnamespace WHERE n.nspname='public') AS constraints,
  (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
     WHERE n.nspname='public')                                       AS funciones,
  (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
     JOIN pg_namespace n ON n.oid=c.relnamespace
     WHERE n.nspname='public' AND NOT t.tgisinternal)               AS triggers,
  (SELECT count(*) FROM pg_policies WHERE schemaname='public')       AS politicas;

\echo ''
\echo '▸ CASO R5 — Estado real de los backends de archivos'
SELECT table_name,
       count(*) FILTER (WHERE column_name='storage_backend')  AS tiene_storage_backend,
       count(*) FILTER (WHERE column_name='external_url')     AS tiene_external_url
FROM information_schema.columns
WHERE table_schema='public' AND table_name IN ('ticket_attachments','invoice_files')
GROUP BY table_name ORDER BY table_name;

SELECT proname, pg_get_function_identity_arguments(oid) AS firma_real
FROM pg_proc
WHERE pronamespace='public'::regnamespace AND proname='insert_invoice_file_metadata';

\echo ''
\echo '▸ CASO R4 — Privilegios de service_role sobre el Help Desk'
SELECT table_name,
       string_agg(privilege_type, ',' ORDER BY privilege_type) AS service_role
FROM information_schema.table_privileges
WHERE grantee='service_role' AND table_schema='public'
  AND table_name IN ('tickets','ticket_comments','ticket_history','ticket_attachments',
                     'helpdesk_clients','contacts','ticket_categories','profiles',
                     'ticket_email_settings')
GROUP BY table_name ORDER BY table_name;

\echo ''
\echo '▸ TABLAS REFERENCIADAS POR EL CÓDIGO QUE NO EXISTEN'
WITH esperadas(table_name, origen) AS (
  VALUES
    ('ticket_category_corrections', 'src/hooks/useTicketCorrection.ts, src/services/ticketClassificationService.ts, src/services/ticketCrudService.ts, supabase/functions/receive-ticket-email/index.ts')
)
SELECT e.table_name, e.origen
FROM esperadas e
WHERE NOT EXISTS (
  SELECT 1 FROM information_schema.tables t
  WHERE t.table_schema='public' AND t.table_name=e.table_name);

\echo ''
\echo '▸ ÍNDICES DECLARADOS QUE FALTAN (Help Desk y módulos activos)'
SELECT m.version, m.name, e.objeto
FROM supabase_migrations.schema_migrations m
CROSS JOIN LATERAL (
  SELECT unnest(ARRAY[
    'idx_ticket_attachments_backend',
    'idx_invoice_files_backend',
    'idx_tickets_sender_email',
    'idx_tickets_created_by',
    'idx_tickets_merged_into',
    'idx_tickets_assigned_open_created_at',
    'idx_ticket_comments_user_id',
    'idx_ticket_history_comment_id',
    'idx_ticket_history_user_id',
    'idx_ticket_history_reapertura_fecha',
    'idx_ticket_notifications_created_at',
    'idx_ticket_notifications_ticket_id'
  ]) AS objeto
) e
WHERE NOT EXISTS (SELECT 1 FROM pg_indexes i WHERE i.schemaname='public' AND i.indexname=e.objeto)
  AND m.version IN ('20260922051053','20260922054930','20260722000000',
                    '20261108221147','20261108222443','20260925182049','20260922025022')
ORDER BY e.objeto;

\echo ''
\echo '===================================================================================='
\echo 'Fin de la auditoría. No se modificó ningún objeto.'
\echo '===================================================================================='
SQL

-- ============================================================================
-- REVERSIÓN MANUAL de R5 + R4 (NO se ejecuta automáticamente)
--
-- IMPORTANTE: este script NO se ejecuta solo si una migración falla. La
-- atomicidad la garantiza `psql -1` (una sola transacción): si R5 o R4 fallan
-- su validación, Postgres revierte AMBAS y el esquema queda intacto.
--
-- Este script es para el caso en que R5 y R4 se aplicaron correctamente pero
-- hay que deshacerlas manualmente.
--
-- Orden de reversión: R5 primero, luego R4.
--   · Al revertir R5, los INSERT con storage_backend vuelven a fallar por la
--     columna ausente (no por el permiso): coincide con el estado previo.
--   · La reversión de R5 REABRE la vulnerabilidad de la RPC (SECURITY DEFINER
--     sin search_path, EXECUTE para PUBLIC/anon) y REVIERTE la exclusión del
--     rol auditor. Es exactamente el estado actual de producción, pero lo
--     correcto es dejar R5 aplicada.
--
-- ────────────────────────────────────────────────────────────────────────────
-- PRECONDICIONES antes de revertir:
--   1. Confirmar que no hay filas en las tablas de archivos con un backend
--      que se perdería. Aquí no se pierde nada: solo se eliminan columnas.
--   2. Guardar evidencia del estado actual (scripts/estado-previo-r4-r5.sql).
-- ────────────────────────────────────────────────────────────────────────────

\echo '╔══════════════════════════════════════════════════════════════════════╗'
\echo '║  REVERSIÓN MANUAL R5 + R4                                           ║'
\echo '║  Esto DEJA la base en el estado previo (vulnerable).               ║'
\echo '╚══════════════════════════════════════════════════════════════════════╝'

\echo ''
\echo '── Estado ANTES de revertir ──'
SELECT (SELECT count(*) FROM public.ticket_attachments) AS filas_adjuntos,
       (SELECT count(*) FROM public.invoice_files)      AS filas_facturas,
       (SELECT count(*) FROM public.invoice_files
         WHERE file_name = 'v.pdf')                    AS filas_verificacion;

-- ── R5 ─────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(
  uuid, text, text, text, integer, text, text);
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(
  uuid, text, text, text, integer);

ALTER TABLE public.invoice_files
  DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
ALTER TABLE public.ticket_attachments
  DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;

DROP INDEX IF EXISTS public.idx_ticket_attachments_backend;
DROP INDEX IF EXISTS public.idx_invoice_files_backend;

-- ── R4 ─────────────────────────────────────────────────────────────────────
REVOKE SELECT, INSERT ON public.ticket_comments    FROM service_role;
REVOKE SELECT, INSERT ON public.ticket_history     FROM service_role;
REVOKE SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments FROM service_role;
REVOKE SELECT ON public.contacts       FROM service_role;
REVOKE SELECT ON public.helpdesk_clients FROM service_role;

\echo ''
\echo '── Estado DESPUÉS de revertir (debe coincidir con el estado previo) ──'
SELECT (SELECT count(*) FROM public.ticket_attachments) AS filas_adjuntos,
       (SELECT count(*) FROM public.invoice_files)      AS filas_facturas,
       (SELECT count(*) FROM information_schema.columns
         WHERE table_schema='public' AND table_name='ticket_attachments'
           AND column_name='storage_backend')           AS col_storage_backend,
       (SELECT count(*) FROM pg_proc
         WHERE pronamespace='public'::regnamespace
           AND proname='insert_invoice_file_metadata')  AS firmas_rpc,
       (SELECT pg_get_function_identity_arguments(oid) FROM pg_proc
         WHERE pronamespace='public'::regnamespace
           AND proname='insert_invoice_file_metadata')  AS firma_rpc;

\echo ''
\echo '── Los DATOS deben sobrevivir (la reversión es de esquema) ──'
SELECT (SELECT count(*) FROM public.tickets)           AS tickets,
       (SELECT count(*) FROM public.ticket_comments)   AS comentarios,
       (SELECT count(*) FROM public.ticket_history)    AS historial;

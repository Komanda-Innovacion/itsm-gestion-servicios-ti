-- ============================================================================
-- EVIDENCIA DE ESTADO PREVIO — R5 + R4 (solo lectura)
-- Proyecto: rpcivoqkuwwkyfmqprcz
-- Ejecutar ANTES de aplicar. Guardar la salida como evidencia.
-- ============================================================================

\echo '╔══════════════════════════════════════════════════════════════════════╗'
\echo '║  EVIDENCIA DE ESTADO PREVIO — aplicación controlada R5 + R4        ║'
\echo '╚══════════════════════════════════════════════════════════════════════╝'

\echo ''
\echo '=== 1. IDENTIFICACIÓN DEL PROYECTO ==='
SELECT current_database() AS base_datos,
       current_setting('server_version') AS version_postgres,
       (SELECT count(*) FROM supabase_migrations.schema_migrations) AS migraciones_registradas,
       (SELECT count(*) FROM pg_policies WHERE schemaname='public') AS politicas_public;

\echo ''
\echo '=== 2. CONTEO DE DATOS (debe ser idéntico después) ==='
SELECT 'tickets' AS tabla, count(*) AS filas FROM public.tickets
UNION ALL SELECT 'ticket_comments', count(*) FROM public.ticket_comments
UNION ALL SELECT 'ticket_history',  count(*) FROM public.ticket_history
UNION ALL SELECT 'ticket_attachments', count(*) FROM public.ticket_attachments
UNION ALL SELECT 'invoice_files',   count(*) FROM public.invoice_files
UNION ALL SELECT 'profiles',        count(*) FROM public.profiles
UNION ALL SELECT 'ticket_categories', count(*) FROM public.ticket_categories
UNION ALL SELECT 'purchases',       count(*) FROM public.purchases
UNION ALL SELECT 'contacts',        count(*) FROM public.contacts
ORDER BY tabla;

\echo ''
\echo '=== 3. PERMISOS DE service_role (R4 los modifica) ==='
SELECT table_name, string_agg(privilege_type, ',' ORDER BY privilege_type) AS privs
FROM information_schema.table_privileges
WHERE grantee='service_role' AND table_schema='public'
  AND table_name IN ('tickets','ticket_comments','ticket_history','ticket_attachments',
                     'helpdesk_clients','contacts','ticket_categories','profiles',
                     'ticket_email_settings')
GROUP BY table_name ORDER BY table_name;

\echo ''
\echo '=== 4. PERMISOS EXECUTE de insert_invoice_file_metadata ==='
SELECT p.proname,
       has_function_privilege('public',p.oid,'EXECUTE')       AS public_ejecuta,
       has_function_privilege('anon',p.oid,'EXECUTE')         AS anon_ejecuta,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS auth_ejecuta,
       has_function_privilege('service_role',p.oid,'EXECUTE')  AS srv_ejecuta
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname='insert_invoice_file_metadata';

\echo ''
\echo '=== 5. DEFINICIÓN Y FIRMA de insert_invoice_file_metadata ==='
SELECT pg_get_function_identity_arguments(p.oid) AS firma,
       pg_get_userbyid(p.proowner)                AS propietario,
       p.prosecdef                                 AS security_definer,
       COALESCE(p.proconfig::text,'NULL')         AS search_path,
       pg_get_functiondef(p.oid)                  AS definicion_completa
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname='insert_invoice_file_metadata';

\echo ''
\echo '=== 6. NÚMERO DE FIRMAS de la RPC (debe ser 1) ==='
SELECT count(*) AS num_firmas FROM pg_proc
WHERE pronamespace='public'::regnamespace AND proname='insert_invoice_file_metadata';

\echo ''
\echo '=== 7. COLUMNAS de las dos tablas de archivos ==='
SELECT table_name,
       count(*) FILTER (WHERE column_name='storage_backend') AS tiene_storage_backend,
       count(*) FILTER (WHERE column_name='external_url')    AS tiene_external_url
FROM information_schema.columns
WHERE table_schema='public' AND table_name IN ('ticket_attachments','invoice_files')
GROUP BY table_name ORDER BY table_name;

\echo ''
\echo '=== 8. RESTRICCIONES (CHECK) de las dos tablas de archivos ==='
SELECT conname, conrelid::regclass::text AS tabla, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE conname IN ('chk_ticket_attachments_backend','chk_invoice_files_backend')
ORDER BY conname;

\echo ''
\echo '=== 9. ÍNDICES de las dos tablas de archivos ==='
SELECT tablename, indexname FROM pg_indexes
WHERE schemaname='public'
  AND tablename IN ('ticket_attachments','invoice_files')
ORDER BY tablename, indexname;

\echo ''
\echo '=== 10. MIGRACIONES REGISTRADAS (las 152 actuales) ==='
SELECT version, name FROM supabase_migrations.schema_migrations
ORDER BY version DESC LIMIT 5;
SELECT count(*) AS total_migraciones FROM supabase_migrations.schema_migrations;

\echo ''
\echo '=== 11. ¿EXISTEN YA LAS MIGRACIONES R4/R5? (deben estar ausentes) ==='
SELECT version, name FROM supabase_migrations.schema_migrations
WHERE version IN ('20261224000000','20261224000001');

\echo ''
\echo '=== 12. INVARIANTES QUE NO DEBEN CAMBIAR ==='
SELECT (SELECT count(*) FROM pg_policies WHERE schemaname='public')  AS politicas_rls,
       (SELECT count(*) FROM cron.job)                              AS jobs_cron,
       (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace) AS funciones_public,
       (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind='r')              AS tablas_public,
       (SELECT count(*) FROM storage.objects WHERE bucket_id='ticket-attachments') AS objetos_storage;

\echo ''
\echo '╔══════════════════════════════════════════════════════════════════════╗'
\echo '║  Fin del estado previo. Guardar esta salida.                      ║'
\echo '╚══════════════════════════════════════════════════════════════════════╝'

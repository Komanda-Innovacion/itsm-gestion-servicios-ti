-- ============================================================================
-- VERIFICACIÓN POSTERIOR — R5 + R4 (solo lectura)
-- Ejecutar DESPUÉS de aplicar. Comparar con la evidencia de estado previo.
-- ============================================================================

\echo '╔══════════════════════════════════════════════════════════════════════╗'
\echo '║  VERIFICACIÓN POSTERIOR — R5 + R4                                   ║'
\echo '╚══════════════════════════════════════════════════════════════════════╝'

\echo ''
\echo '=== V1. CONTEO DE DATOS (debe coincidir con el estado previo) ==='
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
\echo '=== V2. R5 — COLUMNAS de las dos tablas de archivos (deben existir) ==='
SELECT table_name,
       count(*) FILTER (WHERE column_name='storage_backend') AS tiene_storage_backend,
       count(*) FILTER (WHERE column_name='external_url')    AS tiene_external_url
FROM information_schema.columns
WHERE table_schema='public' AND table_name IN ('ticket_attachments','invoice_files')
GROUP BY table_name ORDER BY table_name;

\echo ''
\echo '=== V3. R5 — Defaults y nulabilidad ==='
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema='public'
  AND table_name IN ('ticket_attachments','invoice_files')
  AND column_name IN ('storage_backend','external_url')
ORDER BY table_name, column_name;

\echo ''
\echo '=== V4. R5 — CHECKs (por conrelid) ==='
SELECT conname, conrelid::regclass::text AS tabla, pg_get_constraintdef(oid) AS definicion
FROM pg_constraint
WHERE conname IN ('chk_ticket_attachments_backend','chk_invoice_files_backend')
ORDER BY conname;

\echo ''
\echo '=== V5. R5 — Índices ==='
SELECT tablename, indexname FROM pg_indexes
WHERE schemaname='public'
  AND indexname IN ('idx_ticket_attachments_backend','idx_invoice_files_backend')
ORDER BY indexname;

\echo ''
\echo '=== V6. R5 — RPC: firma, seguridad y EXECUTE ==='
SELECT pg_get_function_identity_arguments(p.oid) AS firma,
       pg_get_userbyid(p.proowner)                AS propietario,
       p.prosecdef                                 AS security_definer,
       COALESCE(p.proconfig::text,'NULL')         AS search_path,
       has_function_privilege('public',p.oid,'EXECUTE')       AS public_ejecuta,
       has_function_privilege('anon',p.oid,'EXECUTE')         AS anon_ejecuta,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS auth_ejecuta,
       has_function_privilege('service_role',p.oid,'EXECUTE')  AS srv_ejecuta,
       (SELECT count(*) FROM pg_proc p2 WHERE p2.pronamespace='public'::regnamespace
         AND p2.proname='insert_invoice_file_metadata')        AS num_firmas
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname='insert_invoice_file_metadata';

\echo ''
\echo '=== V7. R5 — El cuerpo ejecutable NO invoca support_staff ni is_admin ==='
WITH def AS (
  SELECT (SELECT string_agg(u.l, chr(10) ORDER BY u.ord)
            FROM unnest(string_to_array(pg_get_functiondef(p.oid), chr(10)))
                     WITH ORDINALITY AS u(l, ord)
           WHERE u.l NOT LIKE '--%'
             AND u.l NOT LIKE '%  --%') AS codigo
  FROM pg_proc p
  WHERE p.pronamespace='public'::regnamespace AND p.proname='insert_invoice_file_metadata'
)
SELECT
  (codigo ilike '%portal_is_support_staff%') AS invoca_support_staff,
  (codigo ilike '%is_admin%')                AS invoca_is_admin,
  (codigo ilike '%auditor%')                 AS auditor_en_codigo,
  (codigo ilike '%current_setting%')        AS usa_current_setting,
  (codigo ilike '%public.profiles%')        AS consulta_profiles
FROM def;

\echo ''
\echo '=== V8. R4 — Los 10 privilegios de service_role (deben estar) ==='
SELECT p.table_name, p.privilege_type
FROM information_schema.table_privileges p
WHERE p.grantee='service_role' AND p.table_schema='public'
  AND (
    (p.table_name='ticket_comments'    AND p.privilege_type IN ('SELECT','INSERT'))
 OR (p.table_name='ticket_history'     AND p.privilege_type IN ('SELECT','INSERT'))
 OR (p.table_name='ticket_attachments' AND p.privilege_type IN ('SELECT','INSERT','UPDATE','DELETE'))
 OR (p.table_name='contacts'           AND p.privilege_type='SELECT')
 OR (p.table_name='helpdesk_clients'   AND p.privilege_type='SELECT')
  )
ORDER BY p.table_name, p.privilege_type;

\echo ''
\echo '=== V9. R4 — Privilegios NO previstos (deben ser 0 filas) ==='
SELECT p.table_name, p.privilege_type
FROM information_schema.table_privileges p
WHERE p.grantee='service_role' AND p.table_schema='public'
  AND (
    (p.table_name='ticket_comments'    AND p.privilege_type IN ('UPDATE','DELETE'))
 OR (p.table_name='ticket_history'     AND p.privilege_type IN ('UPDATE','DELETE'))
 OR (p.table_name='contacts'           AND p.privilege_type IN ('INSERT','UPDATE','DELETE'))
 OR (p.table_name='helpdesk_clients'   AND p.privilege_type IN ('INSERT','UPDATE','DELETE'))
  )
ORDER BY p.table_name, p.privilege_type;

\echo ''
\echo '=== V10. R4 — anon sin privilegios en las 5 tablas (debe ser 0) ==='
SELECT count(*) AS anon_con_privilegios FROM information_schema.table_privileges
WHERE grantee='anon' AND table_schema='public'
  AND table_name IN ('ticket_comments','ticket_history','ticket_attachments','contacts','helpdesk_clients')
  AND privilege_type IN ('SELECT','INSERT','UPDATE','DELETE');

\echo ''
\echo '=== V11. INVARIANTES QUE NO DEBEN HABER CAMBIADO ==='
SELECT (SELECT count(*) FROM pg_policies WHERE schemaname='public')  AS politicas_rls,
       (SELECT count(*) FROM cron.job)                              AS jobs_cron,
       (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace) AS funciones_public,
       (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relkind='r')              AS tablas_public,
       (SELECT count(*) FROM storage.objects WHERE bucket_id='ticket-attachments') AS objetos_storage;

\echo ''
\echo '=== V12. Pruebas funcionales de autorización (no escriben en negocio) ==='
\echo '-- admin/owner/tecnico: permitidos; auditor/read_only: rechazados'

SET ROLE authenticated;
SET request.jwt.claim.sub = 'aaaa1111-1111-1111-1111-111111111111';  -- admin
DO $$
BEGIN
  BEGIN
    EXECUTE $q$SELECT count(*) FROM public.insert_invoice_file_metadata(
      (SELECT id FROM public.purchases LIMIT 1),'v.pdf','v.pdf','application/pdf',1)$q$;
    RAISE NOTICE 'OK: admin permitido';
  EXCEPTION WHEN others THEN RAISE NOTICE 'FALLA admin -> %', SQLERRM; END;
END $$;
RESET ROLE;
SET request.jwt.claim.sub = '';

SET ROLE authenticated;
SET request.jwt.claim.sub = 'dddd4444-4444-4444-4444-444444444444';  -- auditor
DO $$
BEGIN
  BEGIN
    EXECUTE $q$SELECT count(*) FROM public.insert_invoice_file_metadata(
      (SELECT id FROM public.purchases LIMIT 1),'v.pdf','v.pdf','application/pdf',1)$q$;
    RAISE NOTICE 'FALLA: el auditor pudo insertar';
  EXCEPTION WHEN others THEN RAISE NOTICE 'OK: auditor rechazado -> %', SQLERRM; END;
END $$;
RESET ROLE;
SET request.jwt.claim.sub = '';

SET ROLE anon;
DO $$
BEGIN
  BEGIN
    EXECUTE $q$SELECT count(*) FROM public.insert_invoice_file_metadata(
      (SELECT id FROM public.purchases LIMIT 1),'v.pdf','v.pdf','application/pdf',1)$q$;
    RAISE NOTICE 'FALLA: anon pudo ejecutar';
  EXCEPTION WHEN others THEN RAISE NOTICE 'OK: anon bloqueado -> %', SQLERRM; END;
END $$;
RESET ROLE;

\echo ''
\echo '=== V13. Filas creadas por la verificación (deben limpiarse) ==='
SELECT count(*) AS filas_de_verificacion FROM public.invoice_files
WHERE file_name = 'v.pdf';

\echo ''
\echo '╔══════════════════════════════════════════════════════════════════════╗'
\echo '║  Fin de la verificación. Comparar con el estado previo.            ║'
\echo '╚══════════════════════════════════════════════════════════════════════╝'

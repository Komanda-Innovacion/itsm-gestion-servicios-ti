-- ============================================================================
-- Cierre de la escritura directa al bucket de adjuntos (P0.8 ETAPA 3.4)
--
-- Qué corrige:
--   El bucket `ticket-attachments` tenía una política de INSERT sobre
--   `storage.objects` que admitía CUALQUIER objeto para un usuario
--   autenticado (staff o cliente del portal):
--
--     CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
--     ON storage.objects FOR INSERT TO authenticated
--     WITH CHECK (bucket_id = 'ticket-attachments' AND (…));
--
--   La validación de MIME, tamaño, extensión y firma vivía solo en el
--   navegador (`src/services/attachmentPolicy.ts`), de modo que un
--   `POST /storage/v1/object/ticket-attachments/tickets/<uuid>/payload.exe`
--   con la sesión de un usuario normal era aceptado por el servidor.
--
--   Con esta migración, `authenticated` (y `anon`) dejan de poder escribir en
--   el bucket: toda carga pasa por la Edge Function `upload-ticket-attachment`,
--   que valida identidad, autorización sobre el ticket y contenido.
--
-- ORDEN DE DESPLIEGUE (crítico):
--   1. Desplegar la Edge Function `upload-ticket-attachment` y adaptarla el
--      frontend ANTES de aplicar esta migración.
--   2. Aplicar esta migración.
--   3. Verificar con las consultas del bloque de verificación final.
--
-- Reversible:
--   CREATE POLICY "Portal: staff y cliente suben adjuntos a sus tickets"
--   ON storage.objects FOR INSERT TO authenticated
--   WITH CHECK (bucket_id = 'ticket-attachments' AND (
--     public.portal_is_support_staff()
--     OR ((storage.foldername(name))[1] = 'tickets'
--         AND public.portal_can_view_attachment_path(name))
--   ));
--   (Eso reabre el bypass: solo para reversión de emergencia.)
-- ============================================================================

-- ── 1. Cerrar las políticas de escritura sobre el bucket ────────────────────

DROP POLICY IF EXISTS "Portal: staff y cliente suben adjuntos a sus tickets"
  ON storage.objects;

-- Política histórica (ya eliminada por la migración del Portal de Soporte).
-- El DROP es idempotente y sirve de red de seguridad si alguien la recreó.
DROP POLICY IF EXISTS "Authenticated users can upload ticket attachments"
  ON storage.objects;

-- ── 2. Consistencia de metadatos: `file_path` canónico ─────────────────────
-- Regla: la ruta guardada nunca es absoluta, nunca tiene segmentos vacíos y
-- nunca contiene un segmento de traversal (".."). Aplica a las tres formas
-- de ruta que existen hoy:
--   · web        → tickets/<uuid>/<uuid>-<nombre>
--   · IMAP       → tickets/<uuid>/inbound-<hash>-<nombre>
--   · Cloudinary → itsm-images/tickets/<uuid>/<nombre>_<rand>
DO $$
DECLARE
  v_invalidas text;
BEGIN
  SELECT string_agg(DISTINCT file_path, ' | ') INTO v_invalidas
  FROM public.ticket_attachments
  WHERE file_path IS NULL
     OR file_path ~ '(^|/)\.\.(/|$)'
     OR file_path ~ '^/'
     OR file_path ~ '//'
     OR length(file_path) > 512;

  IF v_invalidas IS NOT NULL THEN
    RAISE EXCEPTION
      'Validación fallida: hay % fila(s) de ticket_attachments con file_path no canónico. '
      'Corregirlas antes de aplicar la restricción: %',
      (SELECT count(*) FROM public.ticket_attachments
        WHERE file_path IS NULL
           OR file_path ~ '(^|/)\.\.(/|$)'
           OR file_path ~ '^/'
           OR file_path ~ '//'
           OR length(file_path) > 512),
      left(v_invalidas, 500);
  END IF;
END
$$;

ALTER TABLE public.ticket_attachments
  DROP CONSTRAINT IF EXISTS chk_ticket_attachments_file_path;

ALTER TABLE public.ticket_attachments
  ADD CONSTRAINT chk_ticket_attachments_file_path
  CHECK (
    file_path IS NOT NULL
    AND file_path !~ '(^|/)\.\.(/|$)'
    AND file_path !~ '^/'
    AND file_path !~ '//'
    AND length(file_path) BETWEEN 1 AND 512
  );

-- ── 3. Capa de defensa en profundidad en el bucket ──────────────────────────
-- Tope de tamaño en la propia capa de Storage: aunque mañana apareciera una
-- ruta de escritura mal validada, no podría dejar un objeto de más de 20 MB
-- (límite inclusivo de la ruta web, el mayor de los tres perfiles).
UPDATE storage.buckets
   SET file_size_limit = 20971520
 WHERE id = 'ticket-attachments'
   AND (file_size_limit IS NULL OR file_size_limit > 20971520);

-- ── 4. La escritura directa de filas de metadatos también se cierra ────────
-- El frontend ya no inserta en `ticket_attachments`: lo hace la Edge Function
-- con `service_role` (que omite RLS). Dejar el INSERT abierto a `authenticated`
-- permitiría crear filas apuntando a rutas arbitrarias.
DROP POLICY IF EXISTS "Portal: staff y cliente suben adjuntos a sus tickets"
  ON public.ticket_attachments;

-- ── 5. Verificación posterior ───────────────────────────────────────────────
DO $$
DECLARE
  v_escritura integer;
  v_publico boolean;
  v_lectura integer;
  v_borrado integer;
BEGIN
  -- 5.1) Ninguna política que permita ESCRIBIR en el bucket para roles
  --      normales. `service_role` omite RLS: las escrituras legítimas pasan
  --      por la Edge Function, no por estas políticas.
  SELECT count(*) INTO v_escritura
  FROM pg_policies p
  WHERE p.schemaname = 'storage'
    AND p.tablename = 'objects'
    AND p.cmd IN ('INSERT', 'UPDATE', 'ALL')
    AND (
      p.roles::text LIKE '%authenticated%'
      OR p.roles::text LIKE '%public%'
      OR p.roles::text LIKE '%anon%'
    )
    AND (
      COALESCE(p.qual, '') LIKE '%ticket-attachments%'
      OR COALESCE(p.with_check, '') LIKE '%ticket-attachments%'
    );

  IF v_escritura > 0 THEN
    RAISE EXCEPTION
      'Validación fallida: quedan % política(s) de escritura sobre storage.objects '
      'para el bucket ticket-attachments. El bypass seguiría abierto.', v_escritura;
  END IF;

  -- 5.2) El bucket sigue siendo privado.
  SELECT public INTO v_publico FROM storage.buckets WHERE id = 'ticket-attachments';
  IF v_publico THEN
    RAISE EXCEPTION 'Validación fallida: el bucket ticket-attachments es público.';
  END IF;

  -- 5.3) La lectura y el borrado por admin siguen disponibles.
  SELECT count(*) INTO v_lectura
  FROM pg_policies p
  WHERE p.schemaname = 'storage'
    AND p.tablename = 'objects'
    AND p.cmd = 'SELECT'
    AND COALESCE(p.qual, '') LIKE '%ticket-attachments%';
  IF v_lectura = 0 THEN
    RAISE EXCEPTION
      'Validación fallida: no queda política de SELECT sobre el bucket: '
      'los adjuntos dejarían de poder descargarse.';
  END IF;

  SELECT count(*) INTO v_borrado
  FROM pg_policies p
  WHERE p.schemaname = 'storage'
    AND p.tablename = 'objects'
    AND p.cmd = 'DELETE'
    AND COALESCE(p.qual, '') LIKE '%ticket-attachments%';

  -- 5.4) La restricción de `file_path` quedó activa.
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_ticket_attachments_file_path'
      AND conrelid = 'public.ticket_attachments'::regclass
  ) THEN
    RAISE EXCEPTION 'Validación fallida: no se creó chk_ticket_attachments_file_path.';
  END IF;

  -- 5.5) `service_role` conserva los privilegios de escritura: las usa la
  --      Edge Function y las rutas backend (portal, IMAP, webhook).
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_privileges
    WHERE grantee = 'service_role'
      AND table_schema = 'public'
      AND table_name = 'ticket_attachments'
      AND privilege_type = 'INSERT'
  ) THEN
    RAISE EXCEPTION
      'Validación fallida: service_role perdió el INSERT sobre ticket_attachments: '
      'la Edge Function no podría registrar los adjuntos.';
  END IF;

  RAISE NOTICE
    'OK: 0 políticas de escritura directa sobre el bucket; bucket privado; '
    'SELECT=% y DELETE=% políticas preservadas; file_path canónico restringido; '
    'service_role conserva INSERT sobre ticket_attachments.',
    v_lectura, v_borrado;
END
$$;

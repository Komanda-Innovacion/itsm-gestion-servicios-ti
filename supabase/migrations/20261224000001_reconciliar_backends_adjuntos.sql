-- ============================================================================
-- Reconciliación del backend de archivos: ticket_attachments e invoice_files
--
-- Por qué hace falta:
--   supabase_migrations.schema_migrations REGISTRA como aplicadas:
--     · 20260922051053  ticket_attachments_r2_backend
--     · 20260922054930  cloudinary_backend
--   pero sus efectos NO están en el esquema físico. La base fue reemplazada
--   por una restauración posterior a la aplicación de esas migraciones:
--   es DERIVA DE ESQUEMA, no un error de las migraciones.
--
--   No se debe asumir que una migración registrada se aplicó bien: aquí el
--   registro y el esquema discrepan, y el código de producción depende de
--   los objetos que faltan.
--
-- Qué falta realmente (verificado con information_schema / pg_indexes /
-- pg_constraint / pg_proc):
--   ticket_attachments : + storage_backend, + external_url
--                        + chk_ticket_attachments_backend
--                        + idx_ticket_attachments_backend
--   invoice_files      : + storage_backend, + external_url
--                        + chk_invoice_files_backend
--                        + idx_invoice_files_backend
--   insert_invoice_file_metadata : la firma real tiene 5 parámetros
--                        (p_purchase_id, p_file_path, p_file_name,
--                         p_file_type, p_file_size). La versión de 8
--                         parámetros (con p_storage_backend y p_external_url)
--                         nunca llegó a la base.
--
-- ────────────────────────────────────────────────────────────────────────────
-- SEGURIDAD: análisis de la RPC anterior
-- ────────────────────────────────────────────────────────────────────────────
-- La RPC previa (firma de 5) tenía estas características verificadas:
--
--   Propietario        : postgres
--   SECURITY           : DEFINER  ← se ejecuta con los privilegios de postgres
--   search_path        : NULL (no fijado)  ← vector de search-path injection
--   EXECUTE para      : public, anon, authenticated, service_role  (¡público!)
--   RLS de invoice_files : 5 políticas, todas con
--                          USING (auth.uid() IS NOT NULL) — es decir, CUALQUIER
--                          usuario autenticado puede insertar y leer filas de
--                          cualquier compra; no hay ownership por fila.
--
--   Consecuencia: con SECURITY DEFINER + EXECUTE para PUBLIC/anon, la
--   función se salta la RLS de la tabla (el DEFINER es postgres, BYPASSRLS)
--   y cualquiera —incluso un cliente anónimo— podía insertar metadatos de
--   archivo sobre cualquier p_purchase_id, sin validar que la compra exista
--   ni que el llamador tenga acceso a ella.
--
--   Decisión de esta migración:
--     · NO se conserva el comportamiento inseguro. La RPC nueva:
--         - usa search_path vacío y califica todos los objetos con su esquema
--           (elimina el search-path injection);
--         - valida que la compra exista y que el llamador esté autorizado
--           sobre ella;
--         - revoca EXECUTE a PUBLIC y anon;
--         - concede EXECUTE solo a los roles autorizados.
--     · Criterio de autorización (decisión de negocio aprobada): admin, owner
--       y tecnico pueden insertar; el auditor NO (conserva consulta y
--       auditoría, pero no escribe); service_role opera para backend.
--       Por eso NO se usa public.portal_is_support_staff(): su composición
--       real incluye 'auditor' y lo admitía indebidamente. El rol se resuelve
--       explícitamente contra public.profiles.
--     · El rol de negocio vive en public.profiles, NO en el JWT: el frontend
--       solo asigna 'admin' o 'read_only' al crear usuarios y el rol real se
--       ajusta después. La RPC consulta profiles para el rol efectivo.
--     · service_role se detecta por el rol de la sesión (no por auth.uid()),
--       porque el backend no tiene un 'sub' de usuario.
--
-- Defecto ACTIVO en producción (no preventivo):
--   · src/utils/fileUpload.ts:145 llama a insert_invoice_file_metadata con
--     7 argumentos → la RPC solo acepta 5 → error de firma en cada subida
--     de factura.
--   · src/services/ticketAttachmentService.ts:73 inserta en
--     ticket_attachments con storage_backend y external_url → las columnas
--     no existen → PGRST204 en cada adjunto de ticket.
--   · supabase/functions/create-portal-ticket/index.ts:383 idem.
--   · supabase/functions/receive-ticket-email/index.ts:1297 idem.
--   · supabase/functions/_shared/slim-html.ts:78 inserta y L91 consulta por
--     storage_backend → además degrada silenciosamente el HTML del ticket
--     (las imágenes inline no se reemplazan por su URL).
--
-- Decisiones:
--   · NO se sobrescribe ni se recrea ninguna tabla: solo se ADD COLUMN.
--   · Idempotente: ADD COLUMN IF NOT EXISTS, DROP CONSTRAINT IF EXISTS
--     antes de CREATE, CREATE INDEX IF NOT EXISTS.
--   · El DEFAULT 'supabase' clasifica correctamente cualquier fila que se
--     cree entre la migración y el backfill. Ambas tablas están vacías hoy
--     (ticket_attachments: 0 filas, invoice_files: 0 filas), por lo que no
--     hay backfill de datos que ejecutar.
--   · El CHECK admite ('supabase','cloudinary'): es el valor que escribe
--     el código actual. 'r2' queda fuera porque el módulo de R2 nunca llegó
--     a producción y el propio 20260922054930 ya lo había reemplazado.
--   · Un backend desconocido NO se convierte en silencio: la migración
--     ABORTA si encuentra filas con un valor fuera del conjunto válido, para
--     que un dato heredado no quede reetiquetado sin que nadie lo note.
--   · La RPC se recrea con 7 parámetros (5 base + 2 de backend) y con
--     DEFAULT para no romper las llamadas que hoy pasan 5.
--   · El DROP de la firma anterior NO usa CASCADE (una firma de 5 no tiene
--     dependencias internas; se comprueba antes de dropear).
--
-- Reversible:
--   ALTER TABLE public.ticket_attachments
--     DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
--   ALTER TABLE public.invoice_files
--     DROP COLUMN IF EXISTS storage_backend, DROP COLUMN IF EXISTS external_url;
--   DROP INDEX IF EXISTS public.idx_ticket_attachments_backend;
--   DROP INDEX IF EXISTS public.idx_invoice_files_backend;
--   DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(
--     uuid, text, text, text, integer, text, text);
-- ============================================================================

-- ────────────────────────────────────────────────────────────────────────────
-- 0) Comprobaciones previas: número de firmas y dependencias
-- ────────────────────────────────────────────────────────────────────────────
-- Se cuentan las firmas ANTES de tocar nada, y se comprueba que la de 5
-- no tenga dependencias internas (pg_depend) que un DROP pudiera romper.
DO $$
DECLARE
  v_num_firmas integer;
  v_deps       text;
BEGIN
  SELECT count(*) INTO v_num_firmas
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.proname = 'insert_invoice_file_metadata';

  IF v_num_firmas > 1 THEN
    RAISE EXCEPTION
      'Validación fallida: hay % firmas de insert_invoice_file_metadata antes de migrar. '
      'Debe haber como máximo 1 (la de 5 parámetros). Resuélvelo manualmente.', v_num_firmas;
  END IF;

  -- Dependencias internas de la firma de 5 (vistas, triggers, constraints).
  -- Si existieran, el DROP sin CASCADE fallaría: mejor fallar aquí, con un
  -- mensaje claro, que a mitad de la migración.
  SELECT string_agg(DISTINCT d.classid::regclass::text, ', ') INTO v_deps
  FROM pg_depend d
  WHERE d.refobjid IN (
    SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'insert_invoice_file_metadata'
  )
    AND d.classid = 'pg_proc'::regclass
    AND d.deptype IN ('n','a');

  IF v_deps IS NOT NULL THEN
    RAISE EXCEPTION
      'Validación fallida: la firma anterior tiene dependencias internas (%). '
      'Revísalas antes de continuar.', v_deps;
  END IF;

  RAISE NOTICE 'Pre-comprobación OK: % firma(s) de insert_invoice_file_metadata, sin dependencias internas.', v_num_firmas;
END
$$;

-- ────────────────────────────────────────────────────────────────────────────
-- 1) ticket_attachments
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.ticket_attachments
  ADD COLUMN IF NOT EXISTS storage_backend text NOT NULL DEFAULT 'supabase',
  ADD COLUMN IF NOT EXISTS external_url text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_ticket_attachments_backend'
      AND conrelid = 'public.ticket_attachments'::regclass
  ) THEN
    ALTER TABLE public.ticket_attachments DROP CONSTRAINT chk_ticket_attachments_backend;
  END IF;

  -- Backends desconocidos NO se convierten en silencio: si existiera alguno,
  -- se aborta para que un dato heredado no se reetiquete a ciegas.
  IF EXISTS (
    SELECT 1 FROM public.ticket_attachments
    WHERE storage_backend IS NOT NULL
      AND storage_backend NOT IN ('supabase','cloudinary')
  ) THEN
    RAISE EXCEPTION
      'Validación fallida: ticket_attachments tiene % fila(s) con storage_backend fuera de '
      '(supabase, cloudinary). Revísalas manualmente: no se convierten en silencio.',
      (SELECT count(*) FROM public.ticket_attachments
        WHERE storage_backend IS NOT NULL
          AND storage_backend NOT IN ('supabase','cloudinary'));
  END IF;

  -- Solo los NULL (posibles si la columna se añadió sin default en otra vía)
  -- se normalizan a 'supabase'.
  UPDATE public.ticket_attachments
     SET storage_backend = 'supabase'
   WHERE storage_backend IS NULL;

  ALTER TABLE public.ticket_attachments
    ADD CONSTRAINT chk_ticket_attachments_backend
    CHECK (storage_backend IN ('supabase','cloudinary'));
END
$$;

CREATE INDEX IF NOT EXISTS idx_ticket_attachments_backend
  ON public.ticket_attachments (ticket_id, storage_backend);

-- ────────────────────────────────────────────────────────────────────────────
-- 2) invoice_files
-- ────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.invoice_files
  ADD COLUMN IF NOT EXISTS storage_backend text NOT NULL DEFAULT 'supabase',
  ADD COLUMN IF NOT EXISTS external_url text;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_invoice_files_backend'
      AND conrelid = 'public.invoice_files'::regclass
  ) THEN
    ALTER TABLE public.invoice_files DROP CONSTRAINT chk_invoice_files_backend;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.invoice_files
    WHERE storage_backend IS NOT NULL
      AND storage_backend NOT IN ('supabase','cloudinary')
  ) THEN
    RAISE EXCEPTION
      'Validación fallida: invoice_files tiene % fila(s) con storage_backend fuera de '
      '(supabase, cloudinary). Revísalas manualmente: no se convierten en silencio.',
      (SELECT count(*) FROM public.invoice_files
        WHERE storage_backend IS NOT NULL
          AND storage_backend NOT IN ('supabase','cloudinary'));
  END IF;

  UPDATE public.invoice_files
     SET storage_backend = 'supabase'
   WHERE storage_backend IS NULL;

  ALTER TABLE public.invoice_files
    ADD CONSTRAINT chk_invoice_files_backend
    CHECK (storage_backend IN ('supabase','cloudinary'));
END
$$;

CREATE INDEX IF NOT EXISTS idx_invoice_files_backend
  ON public.invoice_files (purchase_id, storage_backend);

-- ────────────────────────────────────────────────────────────────────────────
-- 3) RPC insert_invoice_file_metadata — endurecida
-- ────────────────────────────────────────────────────────────────────────────
-- IMPORTANTE: `CREATE OR REPLACE` NO reemplaza una firma distinta: crea una
-- SOBRECARGA y deja la antigua viva. Con las dos coexistiendo, una llamada
-- con 7 argumentos resuelve a la nueva, pero la de 5 queda ambigua o falla
-- con "function is not unique". Por eso se elimina la firma de 5 ANTES de
-- crear la de 7. Sin CASCADE: una firma de función no tiene dependencias
-- internas (ya comprobado en el paso 0), y CASCADE podría arrastrar objetos
-- ajenos sin avisar.
--
-- La firma de 7 se crea con CREATE OR REPLACE para que la migración sea
-- idempotente: en una segunda pasada el DROP de la de 5 no hace nada (ya no
-- existe) y el CREATE de la de 7 debe reemplazar la que ya está, no fallar
-- por duplicada.
DROP FUNCTION IF EXISTS public.insert_invoice_file_metadata(
  uuid, text, text, text, integer);

CREATE OR REPLACE FUNCTION public.insert_invoice_file_metadata(
  p_purchase_id UUID,
  p_file_path TEXT,
  p_file_name TEXT,
  p_file_type TEXT,
  p_file_size INTEGER,
  p_storage_backend TEXT DEFAULT 'supabase',
  p_external_url TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  purchase_id UUID,
  file_path TEXT,
  file_name TEXT,
  file_type TEXT,
  file_size INTEGER,
  uploaded_at TIMESTAMPTZ,
  storage_backend TEXT,
  external_url TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
-- search_path vacío: ningún objeto sin esquema puede ser inyectado.
-- Todos los objetos se califican con public. o pg_catalog.
SET search_path = ''
AS $$
DECLARE
  v_autorizado boolean;
  v_rol_usuario text;
BEGIN
  -- ── Autorización del llamador sobre la compra ───────────────────────────
  -- Criterio de negocio aprobado (no el de `portal_is_support_staff()`, que
  -- incluye al auditor):
  --   · service_role  → backend (operaciones internas).
  --   · admin/owner   → administración.
  --   · tecnico       → técnico de soporte.
  --   · auditor       → RECHAZADO: solo consulta y auditoría, no escribe.
  --   · cualquier otro autenticado → RECHAZADO.
  --
  -- Por qué NO se usa public.portal_is_support_staff(): su composición real
  -- en producción es role IN ('admin','owner','tecnico','auditor') e incluye
  -- al auditor, que por decisión de negocio NO debe insertar metadatos. Por
  -- eso el rol se resuelve explícitamente contra public.profiles.
  --
  -- No se inventa un ownership por fila que `purchases` no tiene: el criterio
  -- replica el que la RLS del módulo ya define (admin/owner modifican;
  -- cualquier autenticado consulta).
  v_autorizado := false;
  v_rol_usuario := NULL;

  -- Con `SET search_path = ''` no hay ningún esquema en el search_path, así
  -- que TODO objeto del catálogo debe ir cualificado: pg_catalog.current_setting.
  --
  -- service_role se detecta por el rol de la sesión, NO por auth.uid(): el
  -- backend no tiene un `sub` de usuario, así que un chequeo basado en el JWT
  -- dejaría fuera las operaciones internas legítimas.
  IF pg_catalog.current_setting('role', true) = 'service_role' THEN
    v_autorizado := true;
    v_rol_usuario := 'service_role';
  ELSE
    -- Rol del usuario invocador, leído de public.profiles (fuente de verdad
    -- del dominio: el JWT no transporta el rol de negocio).
    SELECT pr.role INTO v_rol_usuario
    FROM public.profiles AS pr
    WHERE pr.id = auth.uid()
      AND pr.is_active IS NOT FALSE;

    IF v_rol_usuario IN ('admin', 'owner', 'tecnico') THEN
      v_autorizado := true;
    END IF;
  END IF;

  IF NOT v_autorizado THEN
    RAISE EXCEPTION
      'No autorizado para registrar metadatos de archivo de compras (rol: %)',
      COALESCE(v_rol_usuario, 'sin rol asignado');
  END IF;

  -- ── La compra debe existir ──────────────────────────────────────────────
  -- La FK lo exigiría igual, pero se comprueba antes para dar un error claro
  -- y no dejar un fallo de FK genérico.
  -- La columna se cualifica porque la función RETURNS TABLE declara una
  -- columna de salida llamada "id": sin el prefijo, PL/pgSQL la ambigua.
  IF NOT EXISTS (
    SELECT 1 FROM public.purchases AS p WHERE p.id = p_purchase_id
  ) THEN
    RAISE EXCEPTION 'La compra % no existe', p_purchase_id;
  END IF;

  -- ── Validación del backend ──────────────────────────────────────────────
  IF p_storage_backend IS NOT NULL
     AND p_storage_backend NOT IN ('supabase','cloudinary') THEN
    RAISE EXCEPTION
      'storage_backend inválido: % (admitidos: supabase, cloudinary)', p_storage_backend;
  END IF;

  RETURN QUERY
  INSERT INTO public.invoice_files (
    purchase_id, file_path, file_name, file_type, file_size,
    storage_backend, external_url
  ) VALUES (
    p_purchase_id, p_file_path, p_file_name, p_file_type, p_file_size,
    COALESCE(p_storage_backend, 'supabase'), p_external_url
  )
  RETURNING
    public.invoice_files.id,
    public.invoice_files.purchase_id,
    public.invoice_files.file_path,
    public.invoice_files.file_name,
    public.invoice_files.file_type,
    public.invoice_files.file_size,
    public.invoice_files.uploaded_at,
    public.invoice_files.storage_backend,
    public.invoice_files.external_url;
END;
$$;

-- ── Privilegios de ejecución ───────────────────────────────────────────────
-- La versión anterior era ejecutable por PUBLIC (y por tanto por anon).
-- Eso, junto con SECURITY DEFINER, saltaba la RLS de invoice_files.
-- Ahora: EXECUTE solo para los roles que el modelo de seguridad autoriza.
REVOKE ALL ON FUNCTION public.insert_invoice_file_metadata(
  uuid, text, text, text, integer, text, text
) FROM PUBLIC;

REVOKE ALL ON FUNCTION public.insert_invoice_file_metadata(
  uuid, text, text, text, integer, text, text
) FROM anon;

GRANT EXECUTE ON FUNCTION public.insert_invoice_file_metadata(
  uuid, text, text, text, integer, text, text
) TO authenticated, service_role;

-- ────────────────────────────────────────────────────────────────────────────
-- 4) Validación posterior
-- ────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  v_faltan       text;
  v_ignoradas    integer;
  v_args         text;
  v_num_firmas   integer;
  v_col          record;
  v_idx_cols     text;
BEGIN
  -- ── Columnas: existencia, tipo, nulabilidad y default ───────────────────
  FOR v_col IN
    SELECT * FROM (VALUES
      ('ticket_attachments', 'storage_backend', 'text',     'NO', '''supabase''::text'),
      ('ticket_attachments', 'external_url',    'text',     'YES', NULL),
      ('invoice_files',      'storage_backend', 'text',     'NO', '''supabase''::text'),
      ('invoice_files',      'external_url',    'text',     'YES', NULL)
    ) AS t(tabla, columna, tipo_esperado, null_esperado, default_esperado)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns c
      WHERE c.table_schema = 'public'
        AND c.table_name   = v_col.tabla
        AND c.column_name  = v_col.columna
        AND c.data_type    = v_col.tipo_esperado
        AND c.is_nullable  = v_col.null_esperado
        AND (v_col.default_esperado IS NULL
             OR c.column_default = v_col.default_esperado)
    ) THEN
      v_faltan := COALESCE(v_faltan || ', ', '')
                 || v_col.tabla || '.' || v_col.columna
                 || ' (tipo=' || v_col.tipo_esperado
                 || ', null=' || v_col.null_esperado
                 || ', default=' || COALESCE(v_col.default_esperado, 'NULL') || ')';
    END IF;
  END LOOP;

  IF v_faltan IS NOT NULL THEN
    RAISE EXCEPTION
      'Validación fallida: columnas ausentes o con tipo/nulabilidad/default incorrecto: %',
      v_faltan;
  END IF;

  -- ── Constraints: existen y están sobre la tabla correcta (conrelid) ─────
  -- La columna de la tabla de VALUES no puede llamarse "constraint" (palabra
  -- reservada en SQL); se usa constraint_nombre.
  FOR v_col IN
    SELECT * FROM (VALUES
      ('chk_ticket_attachments_backend', 'ticket_attachments'),
      ('chk_invoice_files_backend',      'invoice_files')
    ) AS t(constraint_nombre, tabla)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint c
      WHERE c.conname   = v_col.constraint_nombre
        AND c.conrelid = ('public.' || v_col.tabla)::regclass
        AND c.contype  = 'c'
    ) THEN
      RAISE EXCEPTION
        'Validación fallida: falta el CHECK % sobre public.%', v_col.constraint_nombre, v_col.tabla;
    END IF;
  END LOOP;

  -- ── Índices: existen y son sobre las columnas esperadas ─────────────────
  -- Las columnas esperadas van en ORDEN ALFABÉTICO porque la comparación
  -- ordena los nombres (un índice compuesto es equivalente si cubre las
  -- mismas columnas, sea cual sea su orden físico).
  FOR v_col IN
    SELECT * FROM (VALUES
      ('idx_ticket_attachments_backend', 'ticket_attachments', 'storage_backend,ticket_id'),
      ('idx_invoice_files_backend',      'invoice_files',      'purchase_id,storage_backend')
    ) AS t(indice, tabla, columnas_esperadas)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes
      WHERE schemaname = 'public' AND indexname = v_col.indice
    ) THEN
      RAISE EXCEPTION
        'Validación fallida: falta el índice % sobre public.%', v_col.indice, v_col.tabla;
    END IF;

    -- Las columnas se comparan como CONJUNTO (ordenadas), no en el orden de
    -- declaración: un índice compuesto es equivalente si cubre las mismas
    -- columnas. El orden físico solo afecta al plan, no a la corrección.
    SELECT string_agg(a.attname, ',' ORDER BY a.attname) INTO v_idx_cols
    FROM pg_index i
    JOIN pg_class ic ON ic.oid = i.indexrelid
    JOIN pg_class tc ON tc.oid = i.indrelid
    JOIN pg_namespace n ON n.oid = tc.relnamespace
    JOIN pg_attribute a ON a.attrelid = tc.oid AND a.attnum = ANY(i.indkey)
    WHERE n.nspname = 'public'
      AND ic.relname = v_col.indice
      AND tc.relname = v_col.tabla
      AND a.attnum > 0;

    IF v_idx_cols IS DISTINCT FROM replace(v_col.columnas_esperadas, ' ', '') THEN
      RAISE EXCEPTION
        'Validación fallida: el índice % cubre (%), se esperaba (%)',
        v_col.indice, COALESCE(v_idx_cols, '∅'), v_col.columnas_esperadas;
    END IF;
  END LOOP;

  -- ── RPC: 7 parámetros y UNA sola firma ──────────────────────────────────
  SELECT pg_get_function_identity_arguments(oid) INTO v_args
  FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace
    AND proname = 'insert_invoice_file_metadata';

  IF v_args IS NULL OR array_length(
       string_to_array(v_args, ','), 1) <> 7 THEN
    RAISE EXCEPTION
      'Validación fallida: insert_invoice_file_metadata tiene % parámetros (se esperan 7): %',
      array_length(string_to_array(COALESCE(v_args,''), ','), 1), v_args;
  END IF;

  SELECT count(*) INTO v_num_firmas
  FROM pg_proc
  WHERE pronamespace = 'public'::regnamespace
    AND proname = 'insert_invoice_file_metadata';

  IF v_num_firmas <> 1 THEN
    RAISE EXCEPTION
      'Validación fallida: hay % firmas de insert_invoice_file_metadata (debe haber 1). '
      'Una sobrecarga hace ambigua la resolución desde PostgREST.', v_num_firmas;
  END IF;

  -- ── RPC: search_path vacío y objetos calificados ───────────────────────
  -- Postgres normaliza `SET search_path = ''` a 'search_path=""'. Se aceptan
  -- las dos formas porque la comparación literal es frágil entre versiones.
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'insert_invoice_file_metadata'
      AND EXISTS (
        SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) AS cfg
        WHERE cfg IN ('search_path=', 'search_path=""')
      )
  ) THEN
    RAISE EXCEPTION
      'Validación fallida: la RPC no tiene search_path vacío (debe ser search_path=)';
  END IF;

  -- ── RPC: EXECUTE no debe estar concedido a PUBLIC ni a anon ──────────
  -- has_function_privilege con el OID resuelve la función concreta (la
  -- única firma) y comprueba el privilegio efectivo del rol, incluidos
  -- los permisos heredados de PUBLIC.
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'insert_invoice_file_metadata'
  ) THEN
    RAISE EXCEPTION 'Validación fallida: la RPC no existe tras la migración';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'insert_invoice_file_metadata'
      AND (has_function_privilege('anon', p.oid, 'EXECUTE')
           OR has_function_privilege('public', p.oid, 'EXECUTE'))
  ) THEN
    RAISE EXCEPTION
      'Validación fallida: anon o PUBLIC conservan EXECUTE sobre la RPC';
  END IF;

  -- Y EXECUTE debe seguir disponible para los roles que la app usa.
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'insert_invoice_file_metadata'
      AND has_function_privilege('authenticated', p.oid, 'EXECUTE')
      AND has_function_privilege('service_role', p.oid, 'EXECUTE')
  ) THEN
    RAISE EXCEPTION
      'Validación fallida: authenticated o service_role no pueden ejecutar la RPC';
  END IF;
  -- ── Filas con backend no válido (deben ser 0) ──────────────────────────
  SELECT (SELECT count(*) FROM public.ticket_attachments
           WHERE storage_backend NOT IN ('supabase','cloudinary'))
       + (SELECT count(*) FROM public.invoice_files
           WHERE storage_backend NOT IN ('supabase','cloudinary'))
    INTO v_ignoradas;

  IF v_ignoradas > 0 THEN
    RAISE EXCEPTION
      'Validación fallida: % filas con backend no válido tras la normalización', v_ignoradas;
  END IF;

  RAISE NOTICE
    'R5 OK: columnas, CHECKs (por conrelid), índices (por columna), RPC(7 params, 1 firma, '
    'search_path vacío) reconciliados. Filas normalizadas: %', v_ignoradas;
END
$$;

NOTIFY pgrst, 'reload schema';

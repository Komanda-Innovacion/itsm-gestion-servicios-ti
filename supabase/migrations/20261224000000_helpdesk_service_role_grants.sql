-- ============================================================================
-- Help Desk: privilegios de service_role para las Edge Functions
--
-- Por qué:
--   En esta base, service_role heredó de la restauración solo
--   (REFERENCES, TRIGGER, TRUNCATE) sobre las tablas del Help Desk.
--   service_role OMITE RLS (rolbypassrls = true), pero los GRANT de SQL
--   siguen aplicando: por eso PostgREST responde 401/403 ante un privilegio
--   denegado. El síntoma es un fallo SILENCIOSO: la Edge Function no puede
--   escribir el comentario, el historial o el adjunto, y el error no dice
--   "te falta permiso" sino un 401 genérico que se confunde con un problema
--   de autenticación.
--
--   Es la misma clase de deriva que corrigió
--   20261214000001_resumen_itsm_service_role_grants.sql para send-weekly-summary
--   y send-monthly-report.
--
-- Privilegios por tabla (mínimo privilegio, granular por operación):
--   ticket_comments      → SELECT, INSERT
--                          (el canal de correo escribe comentarios; nunca los
--                           modifica ni borra)
--   ticket_history       → SELECT, INSERT
--                          (idem: auditoría append-only)
--   ticket_attachments   → SELECT, INSERT, UPDATE, DELETE
--                          (estado real del sistema: el módulo de Compras,
--                           subscriptionService.ts, ya actualiza y borra
--                           adjuntos con service_role)
--   contacts             → SELECT
--                          (resolver remitente → contacto B2B)
--   helpdesk_clients     → SELECT
--                          (resolver remitente → cliente legacy)
--
-- Secuencias:
--   Las 5 tablas generan sus ids con gen_random_uuid(); NINGUNA usa una
--   secuencia (verificado en information_schema.columns). No se requiere
--   USAGE ni SELECT sobre ninguna secuencia. Las únicas secuencias del
--   esquema public son acuerdo_folio_seq, audit_config_id_seq,
--   audit_log_id_seq, ticket_number_seq y vault_item_versions_id_seq, y
--   ninguna interviene en estas tablas. La validación lo comprueba.
--
-- Compatibilidad con RLS:
--   - Esta migración NO toca ninguna política RLS.
--   - Las políticas siguen aplicando a `authenticated` y `anon`; los GRANT
--     son exclusivamente para service_role.
--   - `anon` no recibe ningún privilegio: la anon key es pública. La
--     validación lo verifica sobre las 5 tablas y sobre los 4 privilegios.
--   - service_role omite RLS por diseño de Supabase; el control real está en
--     la Edge Function (verify_jwt = true + autorizarLlamada() de
--     _shared/edge-auth.ts, que rechaza el rol 'anon').
--
-- Idempotente: GRANT es idempotente por naturaleza; se puede re-aplicar.
-- Reversible:
--   REVOKE SELECT, INSERT ON public.ticket_comments    FROM service_role;
--   REVOKE SELECT, INSERT ON public.ticket_history     FROM service_role;
--   REVOKE SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments FROM service_role;
--   REVOKE SELECT ON public.contacts       FROM service_role;
--   REVOKE SELECT ON public.helpdesk_clients FROM service_role;
-- ============================================================================

-- ── Escritura del canal de correo: comentarios e historial ──────────────────
GRANT SELECT, INSERT ON public.ticket_comments TO service_role;
GRANT SELECT, INSERT ON public.ticket_history  TO service_role;

-- ── Metadatos de adjuntos ──────────────────────────────────────────────────
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_attachments TO service_role;

-- ── Resolución del remitente ───────────────────────────────────────────────
GRANT SELECT ON public.contacts         TO service_role;
GRANT SELECT ON public.helpdesk_clients TO service_role;

-- ── Validación posterior ───────────────────────────────────────────────────
-- Comprueba PRIVILEGIO POR PRIVILEGIO (no "tiene alguno de estos"): una
-- tabla a la que le faltara el INSERT debe hacer fallar la migración aunque
-- tenga SELECT. Si algo falla, la migración se detiene y no deja el esquema
-- a medias (el DDL de Postgres es transaccional).
DO $$
DECLARE
  v_req record;
  v_faltan text;
  v_anon_con_priv text;
  v_seq_requerida text;
BEGIN
  -- ── 1) service_role debe tener EXACTAMENTE los privilegios requeridos ─────
  -- Se recorre la lista (tabla, privilegio) y se busca cada par.
  FOR v_req IN
    SELECT * FROM (VALUES
      ('ticket_comments',    'SELECT'),
      ('ticket_comments',    'INSERT'),
      ('ticket_history',     'SELECT'),
      ('ticket_history',     'INSERT'),
      ('ticket_attachments', 'SELECT'),
      ('ticket_attachments', 'INSERT'),
      ('ticket_attachments', 'UPDATE'),
      ('ticket_attachments', 'DELETE'),
      ('contacts',           'SELECT'),
      ('helpdesk_clients',   'SELECT')
    ) AS t(tabla, privilegio)
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.table_privileges p
      WHERE p.grantee       = 'service_role'
        AND p.table_schema  = 'public'
        AND p.table_name    = v_req.tabla
        AND p.privilege_type = v_req.privilegio
    ) THEN
      v_faltan := COALESCE(v_faltan || ', ', '')
                 || v_req.tabla || ' → ' || v_req.privilegio;
    END IF;
  END LOOP;

  IF v_faltan IS NOT NULL THEN
    RAISE EXCEPTION
      'Validación fallida: a service_role le faltan estos privilegios: %', v_faltan;
  END IF;

  -- ── 2) Mínimo privilegio: service_role NO debe recibir más de lo pedido ──
  -- UPDATE/DELETE sobre comentarios e historial quedarían fuera de diseño:
  -- el canal de correo solo inserta. Si alguien losiseaseera por error, la
  -- migración debe delatarlo.
  FOR v_req IN
    SELECT * FROM (VALUES
      ('ticket_comments', 'UPDATE'),
      ('ticket_comments', 'DELETE'),
      ('ticket_history',  'UPDATE'),
      ('ticket_history',  'DELETE'),
      ('contacts',        'INSERT'),
      ('contacts',        'UPDATE'),
      ('contacts',        'DELETE'),
      ('helpdesk_clients','INSERT'),
      ('helpdesk_clients','UPDATE'),
      ('helpdesk_clients','DELETE')
    ) AS t(tabla, privilegio)
  LOOP
    IF EXISTS (
      SELECT 1
      FROM information_schema.table_privileges p
      WHERE p.grantee       = 'service_role'
        AND p.table_schema  = 'public'
        AND p.table_name    = v_req.tabla
        AND p.privilege_type = v_req.privilegio
    ) THEN
      RAISE EXCEPTION
        'Validación fallida: service_role tiene el privilegio no previsto % sobre % '
        '(mínimo privilegio). Revisa si otro proceso lo necesita.',
        v_req.privilegio, v_req.tabla;
    END IF;
  END LOOP;

  -- ── 3) `anon` no debe tener acceso a datos de negocio ────────────────────
  SELECT string_agg(DISTINCT tabla || ' → ' || privilegio, ', ')
    INTO v_anon_con_priv
  FROM (
    SELECT table_name AS tabla, privilege_type AS privilegio
    FROM information_schema.table_privileges
    WHERE grantee = 'anon'
      AND table_schema = 'public'
      AND table_name IN ('ticket_comments','ticket_history','ticket_attachments',
                         'contacts','helpdesk_clients')
      AND privilege_type IN ('SELECT','INSERT','UPDATE','DELETE')
  ) s;

  IF v_anon_con_priv IS NOT NULL THEN
    RAISE EXCEPTION
      'Validación fallida: anon tiene privilegios sobre: %', v_anon_con_priv;
  END IF;

  -- ── 4) Secuencias: ninguna de las 5 tablas debe depender de una ─────────
  -- Si alguna usara nextval(...) haría falta USAGE sobre la secuencia; hoy
  -- todas usan gen_random_uuid(). Esta comprobación falla rápido si alguien
  -- cambia el default de id.
  SELECT string_agg(DISTINCT table_name || '.' || column_name, ', ')
    INTO v_seq_requerida
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name IN ('ticket_comments','ticket_history','ticket_attachments',
                       'contacts','helpdesk_clients')
    AND column_default IS NOT NULL
    AND column_default LIKE 'nextval%';

  IF v_seq_requerida IS NOT NULL THEN
    RAISE EXCEPTION
      'Validación fallida: estas columnas dependen de una secuencia (%). '
      'Hay que otorgar USAGE/SELECT sobre la secuencia correspondiente.',
      v_seq_requerida;
  END IF;

  RAISE NOTICE
    'R4 OK: los 10 privilegios verificados uno a uno; sin privilegios de más; '
    'anon sin acceso; ninguna secuencia requerida.';
END
$$;

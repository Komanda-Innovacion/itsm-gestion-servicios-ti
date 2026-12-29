-- ============================================================================
-- P0.1 — Correcciones de seguridad del mecanismo de corte IMAP.
--
-- Corrige los hallazgos del informe de auditoría P0 (fase LOCAL, nada aplicado
-- a producción; esta migración corre en la cadena después de
-- 20261224203004_imap_cutover_authorizations.sql):
--
--   P0-1  Contrato RPC ↔ Edge. consume_imap_cutover devolvía un subconjunto de
--         campos que authorizationMatches() pretendía comparar (mailbox,
--         uidValidity, cutoffUid, consumedAt…), de modo que TODO corte válido
--         era rechazado 403 después de quemar el token. La validación
--         redundante se elimina y la autoridad definitiva pasa a una única RPC.
--   P0-3  El token (UUIDv4 de gen_random_uuid, CSPRNG del motor) se almacena
--         SOLO como SHA-256 (approval_token_hash). El original se entrega una
--         única vez en la respuesta de authorize_imap_cutover.
--   P0-4  El consumo ya no puede ocurrir sin aplicación: apply_imap_cutover
--         consume Y aplica en la MISMA transacción. Un fallo posterior revierte
--         el consumo; un lock ocupado jamás quema el token (el Edge reclama el
--         lock antes de invocar esta RPC).
--   P0-6  El modo recovery exige una discrepancia REAL entre el UIDVALIDITY
--         almacenado y el observado (verificado en SQL, no en el Edge) y
--         resuelve TODOS los eventos abiertos de la discrepancia.
--   P0-7  Privilegios mínimos: authenticated conserva únicamente SELECT en
--         imap_sync_cursor e imap_run_log (con RLS admin de 20261224004703);
--         anon sin privilegios. search_path fijado en is_admin().
--   P0-8  Deduplicación de eventos UIDVALIDITY (un evento por discrepancia
--         mientras permanezca abierta) y purga documentada de autorizaciones.
--
-- Funciones SUSTITUIDAS (se eliminan sus puntos de entrada previos):
--   * consume_imap_cutover()        → su UPDATE condicional vive ahora dentro
--                                     de apply_imap_cutover (misma transacción).
--   * apply_imap_uidvalidity_recovery() → rama recovery de apply_imap_cutover;
--                                     ya no existe vía que aplique una
--                                     recuperación sin consumir autorización.
--
-- Compatibilidad: si existen filas con el token en claro, se hace backfill del
-- hash ANTES de eliminar la columna, de modo que ningún token vigente se
-- invalida al aplicar esta migración.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Helper determinista de hash. sha256() y convert_to() son núcleo (PG11+);
--    no depende de pgcrypto. Solo se usa dentro de las funciones de este
--    subsistema; no se otorga EXECUTE a ningún rol de API.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sha256_hex(p_texto text)
RETURNS text
LANGUAGE sql
IMMUTABLE
RETURNS NULL ON NULL INPUT
AS $$
  SELECT encode(sha256(convert_to(p_texto, 'UTF8')), 'hex')
$$;

REVOKE ALL ON FUNCTION public.sha256_hex(text)
  FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2) P0-3: almacenar solo el hash del token.
-- ----------------------------------------------------------------------------
ALTER TABLE public.imap_cutover_authorizations
  ADD COLUMN IF NOT EXISTS approval_token_hash text;

-- Backfill para bases ya migradas con 20261224203004: el hash del token en
-- claro permite a los tokens vigentes seguir siendo utilizables.
UPDATE public.imap_cutover_authorizations
SET approval_token_hash = public.sha256_hex(approval_token::text)
WHERE approval_token_hash IS NULL
  AND approval_token IS NOT NULL;

ALTER TABLE public.imap_cutover_authorizations
  ALTER COLUMN approval_token_hash SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'imap_cutover_authorizations_token_hash_uniq'
      AND conrelid = 'public.imap_cutover_authorizations'::regclass
  ) THEN
    ALTER TABLE public.imap_cutover_authorizations
      ADD CONSTRAINT imap_cutover_authorizations_token_hash_uniq
      UNIQUE (approval_token_hash);
  END IF;
END $$;

-- La columna en claro desaparece: a partir de aquí la base solo conoce el hash.
ALTER TABLE public.imap_cutover_authorizations
  DROP COLUMN IF EXISTS approval_token;

-- ----------------------------------------------------------------------------
-- 3) P0-1/P0-4: eliminar los puntos de entrada sustituidos.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.consume_imap_cutover(
  uuid, text, bigint, bigint, bigint, text, bigint, date, integer
);

DROP FUNCTION IF EXISTS public.apply_imap_uidvalidity_recovery(
  text, uuid, bigint, bigint, bigint
);

-- ----------------------------------------------------------------------------
-- 4) P0-3: authorize_imap_cutover emite el token UNA sola vez.
--    DROP + CREATE porque cambia el tipo de la columna approval_token
--    (uuid → text) del retorno; los grants se restablecen explícitamente.
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.authorize_imap_cutover(
  text, bigint, bigint, bigint, text, bigint, date, integer, integer
);

CREATE OR REPLACE FUNCTION public.authorize_imap_cutover(
  p_mailbox text,
  p_uidvalidity bigint,
  p_uidnext bigint,
  p_cutoff_uid bigint,
  p_mode text,
  p_from_uid bigint DEFAULT NULL,
  p_since_date date DEFAULT NULL,
  p_latest_limit integer DEFAULT NULL,
  p_expires_seconds integer DEFAULT 900
)
RETURNS TABLE (
  authorization_id uuid,
  approval_token text,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_token uuid := gen_random_uuid();
  v_expires_at timestamptz;
  v_id uuid;
BEGIN
  IF v_user IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Se requiere una identidad admin u owner para autorizar el corte'
      USING ERRCODE = '42501';
  END IF;
  IF NULLIF(trim(p_mailbox), '') IS NULL
     OR p_uidvalidity IS NULL OR p_uidnext IS NULL OR p_cutoff_uid IS NULL
     OR p_cutoff_uid <= 0 OR p_cutoff_uid >= p_uidnext
     OR p_expires_seconds < 60 OR p_expires_seconds > 3600 THEN
    RAISE EXCEPTION 'Punto de corte IMAP inválido' USING ERRCODE = '22023';
  END IF;
  IF p_mode NOT IN ('since', 'latest', 'uid', 'recovery') THEN
    RAISE EXCEPTION 'Modo de corte IMAP inválido' USING ERRCODE = '22023';
  END IF;
  IF p_mode = 'since' AND (p_since_date IS NULL OR p_from_uid IS NOT NULL OR p_latest_limit IS NOT NULL)
     OR p_mode = 'latest' AND (p_latest_limit IS NULL OR p_latest_limit <= 0 OR p_since_date IS NOT NULL OR p_from_uid IS NOT NULL)
     OR p_mode = 'uid' AND (p_from_uid IS NULL OR p_from_uid <= 0 OR p_since_date IS NOT NULL OR p_latest_limit IS NOT NULL) THEN
    RAISE EXCEPTION 'Parámetros incompatibles con el modo de corte'
      USING ERRCODE = '22023';
  END IF;
  IF p_mode = 'recovery'
     AND (p_since_date IS NOT NULL OR p_from_uid IS NOT NULL OR p_latest_limit IS NOT NULL) THEN
    RAISE EXCEPTION 'Parámetros incompatibles con recuperación UIDVALIDITY'
      USING ERRCODE = '22023';
  END IF;
  IF p_from_uid IS NOT NULL AND p_from_uid > p_cutoff_uid THEN
    RAISE EXCEPTION 'from_uid no puede superar cutoff_uid' USING ERRCODE = '22023';
  END IF;

  v_expires_at := now() + make_interval(secs => p_expires_seconds);

  INSERT INTO public.imap_cutover_authorizations (
    mailbox, uidvalidity, uidnext, cutoff_uid, mode, from_uid,
    since_date, latest_limit, approved_by, expires_at, approval_token_hash
  )
  VALUES (
    trim(p_mailbox), p_uidvalidity, p_uidnext, p_cutoff_uid, p_mode, p_from_uid,
    p_since_date, p_latest_limit, v_user, v_expires_at,
    public.sha256_hex(v_token::text)
  )
  RETURNING id INTO v_id;

  -- El token en claro sale ÚNICAMENTE aquí, hacia el administrador que autoriza.
  RETURN QUERY SELECT v_id, v_token::text, v_expires_at;
END;
$$;

REVOKE ALL ON FUNCTION public.authorize_imap_cutover(
  text, bigint, bigint, bigint, text, bigint, date, integer, integer
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_imap_cutover(
  text, bigint, bigint, bigint, text, bigint, date, integer, integer
) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5) P0-1/P0-4/P0-6: apply_imap_cutover — consumo y aplicación atómicos.
--
--    Una sola transacción:
--      a) exige ser dueño del lock vigente del buzón;
--      b) exige coherencia de estado según el modo (recovery = discrepancia
--         real; el resto = sin discrepancia), ANTES de consumir el token;
--      c) consume el token con el MISMO UPDATE condicional de un solo uso,
--         ahora buscando por hash y validando los 9 campos vinculados;
--      d) aplica el corte (exclusiones + cursor) o la recuperación;
--      e) si cualquier paso falla, el consumo se revierte con la transacción.
--
--    Contrato de respuesta (la Edge solo confía en esto):
--      authorized | authorization_id | applied | reason
--      reason ∈ ('aplicado', 'no_valida', 'sin_lock', 'sin_discrepancia',
--                'uidvalidity_cambio')
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.apply_imap_cutover(
  p_approval_token uuid,
  p_mailbox text,
  p_uidvalidity bigint,
  p_uidnext bigint,
  p_cutoff_uid bigint,
  p_mode text,
  p_from_uid bigint DEFAULT NULL,
  p_since_date date DEFAULT NULL,
  p_latest_limit integer DEFAULT NULL,
  p_lock_token uuid DEFAULT NULL,
  p_excluded_uids bigint[] DEFAULT '{}'
)
RETURNS TABLE (
  authorized boolean,
  authorization_id uuid,
  applied boolean,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_mailbox text := NULLIF(trim(p_mailbox), '');
  v_cursor public.imap_sync_cursor%ROWTYPE;
  v_auth_id uuid;
  v_applied integer;
BEGIN
  IF v_mailbox IS NULL
     OR p_approval_token IS NULL
     OR p_lock_token IS NULL
     OR p_uidvalidity IS NULL OR p_uidnext IS NULL OR p_cutoff_uid IS NULL
     OR p_uidvalidity <= 0 OR p_uidnext <= 0
     OR p_cutoff_uid <= 0 OR p_cutoff_uid >= p_uidnext
     OR p_mode NOT IN ('since', 'latest', 'uid', 'recovery') THEN
    RAISE EXCEPTION 'Solicitud de corte IMAP inválida' USING ERRCODE = '22023';
  END IF;

  -- a) El solicitante debe ser la ejecución dueña del lock vigente.
  SELECT * INTO v_cursor
  FROM public.imap_sync_cursor
  WHERE mailbox = v_mailbox
    AND lock_token = p_lock_token
    AND lock_until IS NOT NULL
    AND lock_until > now()
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::uuid, false, 'sin_lock'::text;
    RETURN;
  END IF;

  -- b) Coherencia del estado según el modo. Autoridad en SQL: el Edge no
  --    puede autorizar una recuperación sin discrepancia ni un corte con
  --    UIDVALIDITY cambiado. Ninguno de estos casos consume el token.
  IF p_mode = 'recovery' THEN
    IF v_cursor.uidvalidity IS NULL OR v_cursor.uidvalidity = p_uidvalidity THEN
      RETURN QUERY SELECT false, NULL::uuid, false, 'sin_discrepancia'::text;
      RETURN;
    END IF;
  ELSE
    IF v_cursor.uidvalidity IS NOT NULL AND v_cursor.uidvalidity <> p_uidvalidity THEN
      RETURN QUERY SELECT false, NULL::uuid, false, 'uidvalidity_cambio'::text;
      RETURN;
    END IF;
  END IF;

  -- c) Rango de exclusiones permitido: UID ∈ (0, cutoff_uid].
  IF EXISTS (
    SELECT 1
    FROM unnest(COALESCE(p_excluded_uids, '{}'::bigint[])) AS u(uid)
    WHERE u.uid IS NULL OR u.uid <= 0 OR u.uid > p_cutoff_uid
  ) THEN
    RAISE EXCEPTION 'UIDs excluidos fuera del rango del punto de corte'
      USING ERRCODE = '22023';
  END IF;

  -- d) CONSUMO de un solo uso. UPDATE condicional: bajo READ COMMITTED, una
  --    segunda transacción con el mismo token se bloquea en el row lock y al
  --    reevaluar el WHERE (consumed_at IS NULL) ya no aplica. Exactamente un
  --    consumidor por token, garantizado por el motor.
  UPDATE public.imap_cutover_authorizations a
  SET consumed_at = now(),
      consumed_by = 'poll-imap-tickets'
  WHERE a.approval_token_hash = public.sha256_hex(p_approval_token::text)
    AND a.consumed_at IS NULL
    AND a.expires_at > now()
    AND a.mailbox = v_mailbox
    AND a.uidvalidity = p_uidvalidity
    AND a.uidnext = p_uidnext
    AND a.cutoff_uid = p_cutoff_uid
    AND a.mode = p_mode
    AND a.from_uid IS NOT DISTINCT FROM p_from_uid
    AND a.since_date IS NOT DISTINCT FROM p_since_date
    AND a.latest_limit IS NOT DISTINCT FROM p_latest_limit
  RETURNING a.id INTO v_auth_id;

  IF v_auth_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::uuid, false, 'no_valida'::text;
    RETURN;
  END IF;

  -- e) Aplicación en la MISMA transacción: si falla, el consumo se revierte.
  IF p_mode = 'recovery' THEN
    UPDATE public.imap_sync_cursor
    SET uidvalidity = p_uidvalidity,
        observed_uidvalidity = p_uidvalidity,
        last_processed_uid = p_cutoff_uid,
        is_initialized = true,
        reset_recovery_since = NULL,
        reset_count = reset_count + 1,
        updated_at = now()
    WHERE mailbox = v_mailbox
      AND lock_token = p_lock_token
      AND observed_uidvalidity = p_uidvalidity;
    GET DIAGNOSTICS v_applied = ROW_COUNT;

    IF v_applied <> 1 THEN
      RAISE EXCEPTION
        'La recuperación autorizada no coincidió con la observación vigente';
    END IF;

    -- P0-6: resuelve TODOS los eventos abiertos de esta discrepancia; los de
    -- observaciones anteriores quedan marcados como superados (ninguno abierto).
    UPDATE public.imap_uidvalidity_events
    SET resolution = CASE
      WHEN observed_uidvalidity = p_uidvalidity THEN 'authorized_recovery'
      ELSE 'superseded'
    END
    WHERE mailbox = v_mailbox
      AND resolution IS NULL;
  ELSE
    INSERT INTO public.imap_processed_messages (
      mailbox, uidvalidity, uid, status, outcome, subject, processed_at
    )
    SELECT v_mailbox, p_uidvalidity, u.uid,
           'skipped', 'excluded_until_approval', NULL, now()
    FROM unnest(COALESCE(p_excluded_uids, '{}'::bigint[])) AS u(uid)
    WHERE u.uid IS NOT NULL
    ON CONFLICT (mailbox, uidvalidity, uid) DO NOTHING;

    UPDATE public.imap_sync_cursor
    SET uidvalidity = p_uidvalidity,
        last_processed_uid = p_cutoff_uid,
        is_initialized = true,
        reset_recovery_since = CASE
          WHEN p_mode = 'since' THEN p_since_date
          ELSE NULL
        END,
        updated_at = now()
    WHERE mailbox = v_mailbox
      AND lock_token = p_lock_token;
    GET DIAGNOSTICS v_applied = ROW_COUNT;

    IF v_applied <> 1 THEN
      RAISE EXCEPTION 'El corte autorizado no coincidió con el lock vigente';
    END IF;
  END IF;

  RETURN QUERY SELECT true, v_auth_id, true, 'aplicado'::text;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_imap_cutover(
  uuid, text, bigint, bigint, bigint, text, bigint, date, integer, uuid, bigint[]
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_imap_cutover(
  uuid, text, bigint, bigint, bigint, text, bigint, date, integer, uuid, bigint[]
) TO service_role;

-- ----------------------------------------------------------------------------
-- 6) P0-8: deduplicación de eventos UIDVALIDITY.
--    Mientras una discrepancia (mailbox, observed) permanece abierta, las
--    corridas repetidas NO insertan eventos nuevos. El valor anterior se
--    sigue preservando en imap_sync_cursor.uidvalidity.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_imap_observation(
  p_mailbox text,
  p_lock_token uuid,
  p_uidvalidity bigint,
  p_uidnext bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_previous bigint;
  v_updated integer;
BEGIN
  SELECT uidvalidity INTO v_previous
  FROM public.imap_sync_cursor
  WHERE mailbox = p_mailbox AND lock_token = p_lock_token
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  UPDATE public.imap_sync_cursor
  SET
    uidvalidity = CASE
      WHEN uidvalidity IS NULL OR uidvalidity = p_uidvalidity THEN p_uidvalidity
      ELSE uidvalidity
    END,
    observed_uidvalidity = p_uidvalidity,
    uidnext_observed = p_uidnext,
    last_examined_at = now(),
    updated_at = now()
  WHERE mailbox = p_mailbox AND lock_token = p_lock_token;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_previous IS NOT NULL AND v_previous <> p_uidvalidity THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.imap_uidvalidity_events
      WHERE mailbox = p_mailbox
        AND observed_uidvalidity = p_uidvalidity
        AND resolution IS NULL
    ) THEN
      INSERT INTO public.imap_uidvalidity_events (
        mailbox, previous_uidvalidity, observed_uidvalidity, uidnext_observed,
        lock_token
      )
      VALUES (
        p_mailbox, v_previous, p_uidvalidity, p_uidnext, p_lock_token
      );
    END IF;
  END IF;
  RETURN v_updated = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.update_imap_observation(text, uuid, bigint, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_imap_observation(text, uuid, bigint, bigint)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 7) P0-8: purga documentada de autorizaciones.
--    Retención: conservar consumidas/vencidas >= 30 días para auditoría y
--    ejecutar purge_imap_cutover_authorizations(30) de forma periódica
--    (cron mensual recomendado; NO se activa ningún cron en esta fase).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.purge_imap_cutover_authorizations(
  p_retention_days integer DEFAULT 30
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_days integer := greatest(1, least(COALESCE(p_retention_days, 30), 365));
  v_deleted integer;
BEGIN
  DELETE FROM public.imap_cutover_authorizations
  WHERE GREATEST(expires_at, COALESCE(consumed_at, expires_at))
        < now() - make_interval(days => v_days);
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_imap_cutover_authorizations(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_imap_cutover_authorizations(integer)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 8) P0-7: privilegios mínimos en las tablas IMAP.
--    El ACL es independiente de RLS: no se supone que una política sustituya
--    a un privilegio. authenticated conserva SOLO la lectura que las
--    políticas admin de 20261224004703 hacen utilizable (cursor y corridas);
--    anon no conserva nada. service_role no se toca (R4 fuera de alcance).
-- ----------------------------------------------------------------------------
REVOKE ALL ON public.imap_sync_cursor FROM authenticated;
REVOKE ALL ON public.imap_processed_messages FROM authenticated;
REVOKE ALL ON public.imap_excluded_message_ids FROM authenticated;
REVOKE ALL ON public.inbound_message_claims FROM authenticated;
REVOKE ALL ON public.imap_run_log FROM authenticated;

GRANT SELECT ON public.imap_sync_cursor TO authenticated;
GRANT SELECT ON public.imap_run_log TO authenticated;

REVOKE ALL ON public.imap_sync_cursor,
  public.imap_processed_messages,
  public.imap_excluded_message_ids,
  public.inbound_message_claims,
  public.imap_run_log,
  public.imap_cutover_authorizations,
  public.imap_uidvalidity_events
  FROM anon;

-- Reafirmación idempotente de las tablas del cutover.
REVOKE ALL ON public.imap_cutover_authorizations FROM authenticated;
REVOKE ALL ON public.imap_uidvalidity_events FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON public.imap_cutover_authorizations TO service_role;
GRANT SELECT, INSERT ON public.imap_uidvalidity_events TO service_role;

-- ----------------------------------------------------------------------------
-- 9) P0-7: search_path seguro en is_admin() (SECURITY DEFINER usada por RLS).
--    Cuerpo idéntico al de 20261209153052; solo se fija el search_path.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'owner')
  );
$$;

-- ----------------------------------------------------------------------------
-- 10) Documentación de retención y contrato.
-- ----------------------------------------------------------------------------
COMMENT ON TABLE public.imap_cutover_authorizations IS
  'Aprobaciones IMAP de un solo uso, ligadas a buzón, UIDVALIDITY, UIDNEXT, modo y punto de corte. '
  'El token se entrega UNA sola vez en la respuesta de authorize_imap_cutover y se almacena '
  'únicamente su SHA-256 (approval_token_hash); jamás se persiste en claro ni se registra en logs. '
  'Retención: purge_imap_cutover_authorizations(30) — conservar consumidas/vencidas >= 30 días '
  'para auditoría; ejecución periódica recomendada (sin cron activado en esta fase).';

COMMENT ON FUNCTION public.apply_imap_cutover(uuid, text, bigint, bigint, bigint, text, bigint, date, integer, uuid, bigint[]) IS
  'Consumo y aplicación ATÓMICOS del corte IMAP: valida lock vigente, coherencia de estado por '
  'modo (recovery exige discrepancia real), consume el token por hash (UPDATE condicional de un '
  'solo uso) y aplica exclusiones + cursor o la recuperación UIDVALIDITY, todo en una transacción. '
  'Contrato: (authorized, authorization_id, applied, reason); reason ∈ aplicado | no_valida | '
  'sin_lock | sin_discrepancia | uidvalidity_cambio.';

NOTIFY pgrst, 'reload schema';

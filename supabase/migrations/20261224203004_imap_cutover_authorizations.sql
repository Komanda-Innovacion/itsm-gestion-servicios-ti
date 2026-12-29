-- ============================================================================
-- Autorizaciones de corte IMAP de un solo uso.
--
-- La aprobación la emite una RPC autenticada que exige auth.uid() e is_admin().
-- El poller solo consume el token una vez que EXAMINE confirmó exactamente el
-- buzón, UIDVALIDITY, UIDNEXT y punto de corte autorizados.
-- ============================================================================

CREATE TABLE public.imap_cutover_authorizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  approval_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  mailbox text NOT NULL,
  uidvalidity bigint NOT NULL CHECK (uidvalidity > 0),
  uidnext bigint NOT NULL CHECK (uidnext > 0),
  cutoff_uid bigint NOT NULL CHECK (cutoff_uid > 0),
  mode text NOT NULL CHECK (mode IN ('since', 'latest', 'uid', 'recovery')),
  from_uid bigint CHECK (from_uid IS NULL OR from_uid > 0),
  since_date date,
  latest_limit integer CHECK (latest_limit IS NULL OR latest_limit > 0),
  approved_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  approved_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  consumed_by text,
  CONSTRAINT imap_cutover_authorizations_mode_args_chk CHECK (
    (mode = 'since' AND since_date IS NOT NULL AND from_uid IS NULL AND latest_limit IS NULL)
    OR (mode = 'latest' AND since_date IS NULL AND from_uid IS NULL AND latest_limit IS NOT NULL)
    OR (mode = 'uid' AND since_date IS NULL AND from_uid IS NOT NULL AND latest_limit IS NULL)
    OR (mode = 'recovery' AND since_date IS NULL AND from_uid IS NULL AND latest_limit IS NULL)
  ),
  CONSTRAINT imap_cutover_authorizations_expiry_chk CHECK (expires_at > approved_at),
  CONSTRAINT imap_cutover_authorizations_cutoff_range_chk CHECK (
    cutoff_uid < uidnext
    AND (from_uid IS NULL OR from_uid <= cutoff_uid)
  )
);

CREATE INDEX imap_cutover_authorizations_expiry_idx
  ON public.imap_cutover_authorizations (expires_at)
  WHERE consumed_at IS NULL;

ALTER TABLE public.imap_cutover_authorizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.imap_cutover_authorizations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.imap_cutover_authorizations TO service_role;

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
  approval_token uuid,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_expires_at timestamptz;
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
  RETURN QUERY
  INSERT INTO public.imap_cutover_authorizations (
    mailbox, uidvalidity, uidnext, cutoff_uid, mode, from_uid,
    since_date, latest_limit, approved_by, expires_at
  )
  VALUES (
    trim(p_mailbox), p_uidvalidity, p_uidnext, p_cutoff_uid, p_mode, p_from_uid,
    p_since_date, p_latest_limit, v_user, v_expires_at
  )
  RETURNING id, approval_token, expires_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_imap_cutover(
  p_approval_token uuid,
  p_mailbox text,
  p_uidvalidity bigint,
  p_uidnext bigint,
  p_cutoff_uid bigint,
  p_mode text,
  p_from_uid bigint DEFAULT NULL,
  p_since_date date DEFAULT NULL,
  p_latest_limit integer DEFAULT NULL
)
RETURNS TABLE (
  authorized boolean,
  authorization_id uuid,
  approved_by uuid,
  expires_at timestamptz,
  reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.imap_cutover_authorizations a
  SET consumed_at = now(),
      consumed_by = 'poll-imap-tickets'
  WHERE a.approval_token = p_approval_token
    AND a.consumed_at IS NULL
    AND a.expires_at > now()
    AND a.mailbox = trim(p_mailbox)
    AND a.uidvalidity = p_uidvalidity
    AND a.uidnext = p_uidnext
    AND a.cutoff_uid = p_cutoff_uid
    AND a.mode = p_mode
    AND a.from_uid IS NOT DISTINCT FROM p_from_uid
    AND a.since_date IS NOT DISTINCT FROM p_since_date
    AND a.latest_limit IS NOT DISTINCT FROM p_latest_limit
  RETURNING true, a.id, a.approved_by, a.expires_at, 'autorizado'::text;

  IF FOUND THEN
    RETURN;
  END IF;

  RETURN QUERY SELECT false, NULL::uuid, NULL::uuid, NULL::timestamptz, 'no_valida'::text;
END;
$$;

REVOKE ALL ON FUNCTION public.authorize_imap_cutover(text, bigint, bigint, bigint, text, bigint, date, integer, integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_imap_cutover(uuid, text, bigint, bigint, bigint, text, bigint, date, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_imap_cutover(text, bigint, bigint, bigint, text, bigint, date, integer, integer)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.consume_imap_cutover(uuid, text, bigint, bigint, bigint, text, bigint, date, integer)
  TO service_role;

COMMENT ON TABLE public.imap_cutover_authorizations IS
  'Aprobaciones de un solo uso, ligadas a identidad, buzón, UIDVALIDITY, UIDNEXT y punto de corte IMAP.';

ALTER TABLE public.imap_sync_cursor
  ADD COLUMN IF NOT EXISTS observed_uidvalidity bigint;

CREATE TABLE public.imap_uidvalidity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mailbox text NOT NULL,
  previous_uidvalidity bigint,
  observed_uidvalidity bigint NOT NULL CHECK (observed_uidvalidity > 0),
  uidnext_observed bigint NOT NULL CHECK (uidnext_observed > 0),
  observed_at timestamptz NOT NULL DEFAULT now(),
  lock_token uuid,
  resolution text
);

CREATE INDEX imap_uidvalidity_events_mailbox_idx
  ON public.imap_uidvalidity_events (mailbox, observed_at DESC);

ALTER TABLE public.imap_uidvalidity_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.imap_uidvalidity_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.imap_uidvalidity_events TO service_role;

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
    INSERT INTO public.imap_uidvalidity_events (
      mailbox, previous_uidvalidity, observed_uidvalidity, uidnext_observed, lock_token
    )
    VALUES (p_mailbox, v_previous, p_uidvalidity, p_uidnext, p_lock_token);
  END IF;
  RETURN v_updated = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.update_imap_observation(text, uuid, bigint, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_imap_observation(text, uuid, bigint, bigint)
  TO service_role;

CREATE OR REPLACE FUNCTION public.apply_imap_uidvalidity_recovery(
  p_mailbox text,
  p_lock_token uuid,
  p_uidvalidity bigint,
  p_uidnext bigint,
  p_cutoff_uid bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated integer;
BEGIN
  IF p_uidvalidity IS NULL OR p_uidnext IS NULL OR p_cutoff_uid IS NULL
     OR p_uidvalidity <= 0 OR p_uidnext <= 0
     OR p_cutoff_uid <= 0 OR p_cutoff_uid >= p_uidnext THEN
    RAISE EXCEPTION 'Punto de recuperación UIDVALIDITY inválido' USING ERRCODE = '22023';
  END IF;

  UPDATE public.imap_sync_cursor
  SET uidvalidity = p_uidvalidity,
      observed_uidvalidity = p_uidvalidity,
      last_processed_uid = p_cutoff_uid,
      is_initialized = true,
      reset_recovery_since = NULL,
      reset_count = reset_count + 1,
      updated_at = now()
  WHERE mailbox = p_mailbox
    AND lock_token = p_lock_token
    AND observed_uidvalidity = p_uidvalidity;
  GET DIAGNOSTICS v_updated = ROW_COUNT;

  IF v_updated = 1 THEN
    UPDATE public.imap_uidvalidity_events
    SET resolution = 'authorized_recovery'
    WHERE id = (
      SELECT id
      FROM public.imap_uidvalidity_events
      WHERE mailbox = p_mailbox
        AND observed_uidvalidity = p_uidvalidity
        AND resolution IS NULL
      ORDER BY observed_at DESC
      LIMIT 1
    );
  END IF;
  RETURN v_updated = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_imap_uidvalidity_recovery(text, uuid, bigint, bigint, bigint)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_imap_uidvalidity_recovery(text, uuid, bigint, bigint, bigint)
  TO service_role;

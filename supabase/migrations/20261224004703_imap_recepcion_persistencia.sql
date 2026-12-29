-- ============================================================================
-- Recepción IMAP: cursor, idempotencia, auditoría y procesamiento atómico
--
-- Esta migración NO crea un cron ni importa mensajes. La función de sincronización
-- arranca en modo frío y requiere una inicialización explícita.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.imap_sync_cursor (
  mailbox text PRIMARY KEY,
  host text NOT NULL,
  port integer NOT NULL CHECK (port BETWEEN 1 AND 65535),
  username text NOT NULL,
  uidvalidity bigint,
  last_processed_uid bigint NOT NULL DEFAULT 0
    CHECK (last_processed_uid >= 0),
  is_initialized boolean NOT NULL DEFAULT false,
  uidnext_observed bigint,
  last_examined_at timestamptz,
  last_success_at timestamptz,
  consecutive_errors integer NOT NULL DEFAULT 0
    CHECK (consecutive_errors >= 0),
  last_error text,
  last_error_at timestamptz,
  reset_recovery_since date,
  reset_count integer NOT NULL DEFAULT 0
    CHECK (reset_count >= 0),
  lock_token uuid,
  lock_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.imap_sync_cursor
  ADD COLUMN IF NOT EXISTS is_initialized boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.imap_processed_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mailbox text NOT NULL,
  uidvalidity bigint NOT NULL,
  uid bigint NOT NULL CHECK (uid > 0),
  message_id text,
  in_reply_to text,
  references_ids text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'processed', 'skipped', 'error', 'duplicate')),
  outcome text,
  ticket_id uuid REFERENCES public.tickets(id) ON DELETE SET NULL,
  ticket_comment_id uuid REFERENCES public.ticket_comments(id) ON DELETE SET NULL,
  ticket_number text,
  error_stage text,
  error_message text,
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
  sender_email text,
  subject text,
  message_date timestamptz,
  size_bytes integer CHECK (size_bytes IS NULL OR size_bytes >= 0),
  claimed_at timestamptz,
  processed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT imap_processed_messages_uid_uniq
    UNIQUE (mailbox, uidvalidity, uid)
);

CREATE TABLE IF NOT EXISTS public.imap_excluded_message_ids (
  message_id text PRIMARY KEY,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inbound_message_claims (
  message_id text PRIMARY KEY,
  channel text NOT NULL CHECK (channel IN ('imap', 'resend')),
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'processed', 'error')),
  ticket_id uuid REFERENCES public.tickets(id) ON DELETE SET NULL,
  ticket_comment_id uuid REFERENCES public.ticket_comments(id) ON DELETE SET NULL,
  attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
  claimed_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.imap_run_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running'
    CHECK (status IN ('running', 'ok', 'partial', 'error', 'cold')),
  mailbox text NOT NULL,
  uidvalidity bigint,
  from_uid bigint,
  to_uid bigint,
  uidnext_observed bigint,
  messages_found integer NOT NULL DEFAULT 0,
  messages_processed integer NOT NULL DEFAULT 0,
  tickets_created integer NOT NULL DEFAULT 0,
  comments_created integer NOT NULL DEFAULT 0,
  skipped integer NOT NULL DEFAULT 0,
  errors integer NOT NULL DEFAULT 0,
  attachments_processed integer NOT NULL DEFAULT 0,
  duration_ms integer,
  error_message text
);

ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS source_ref text;

CREATE UNIQUE INDEX IF NOT EXISTS tickets_source_ref_uniq
  ON public.tickets (source_ref)
  WHERE source_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS imap_processed_messages_message_id_idx
  ON public.imap_processed_messages (message_id)
  WHERE message_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS imap_processed_messages_ticket_idx
  ON public.imap_processed_messages (ticket_id)
  WHERE ticket_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS imap_processed_messages_status_idx
  ON public.imap_processed_messages (status, processed_at DESC);

CREATE INDEX IF NOT EXISTS imap_run_log_started_at_idx
  ON public.imap_run_log (started_at DESC);

ALTER TABLE public.imap_sync_cursor ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_processed_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_excluded_message_ids ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inbound_message_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.imap_run_log ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.imap_sync_cursor FROM anon;
REVOKE ALL ON public.imap_processed_messages FROM anon;
REVOKE ALL ON public.imap_excluded_message_ids FROM anon;
REVOKE ALL ON public.inbound_message_claims FROM anon;
REVOKE ALL ON public.imap_run_log FROM anon;

GRANT SELECT ON public.imap_sync_cursor, public.imap_run_log TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.imap_sync_cursor TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.imap_processed_messages TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.imap_excluded_message_ids TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.inbound_message_claims TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.imap_run_log TO service_role;

DROP POLICY IF EXISTS "IMAP: solo admin lee el cursor" ON public.imap_sync_cursor;
CREATE POLICY "IMAP: solo admin lee el cursor"
  ON public.imap_sync_cursor FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "IMAP: solo admin lee corridas" ON public.imap_run_log;
CREATE POLICY "IMAP: solo admin lee corridas"
  ON public.imap_run_log FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.claim_imap_sync(
  p_mailbox text,
  p_host text,
  p_port integer,
  p_username text,
  p_lock_token uuid,
  p_lock_seconds integer DEFAULT 300
)
RETURNS TABLE (
  claimed boolean,
  uidvalidity bigint,
  last_processed_uid bigint,
  uidnext_observed bigint,
  is_initialized boolean,
  reset_recovery_since date,
  consecutive_errors integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_now timestamptz := now();
BEGIN
  IF p_mailbox IS NULL OR p_mailbox = '' OR p_lock_token IS NULL
     OR p_lock_seconds < 30 OR p_lock_seconds > 1800 THEN
    RAISE EXCEPTION 'Parámetros de sincronización IMAP inválidos'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.imap_sync_cursor (
    mailbox, host, port, username, lock_token, lock_until
  )
  VALUES (
    p_mailbox, p_host, p_port, p_username, p_lock_token,
    v_now + make_interval(secs => p_lock_seconds)
  )
  ON CONFLICT (mailbox) DO UPDATE SET
    host = EXCLUDED.host,
    port = EXCLUDED.port,
    username = EXCLUDED.username,
    lock_token = EXCLUDED.lock_token,
    lock_until = EXCLUDED.lock_until,
    updated_at = v_now
  WHERE public.imap_sync_cursor.lock_until IS NULL
     OR public.imap_sync_cursor.lock_until <= v_now
     OR public.imap_sync_cursor.lock_token = p_lock_token;

  RETURN QUERY
  SELECT
    c.lock_token = p_lock_token
      AND c.lock_until IS NOT NULL
      AND c.lock_until > v_now,
    c.uidvalidity,
    c.last_processed_uid,
    c.uidnext_observed,
    c.is_initialized,
    c.reset_recovery_since,
    c.consecutive_errors
  FROM public.imap_sync_cursor c
  WHERE c.mailbox = p_mailbox;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_imap_sync(
  p_mailbox text,
  p_lock_token uuid,
  p_success boolean DEFAULT true,
  p_error text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.imap_sync_cursor
  SET
    lock_token = NULL,
    lock_until = NULL,
    consecutive_errors = CASE WHEN p_success THEN 0 ELSE consecutive_errors + 1 END,
    last_error = CASE WHEN p_success THEN NULL ELSE left(p_error, 1000) END,
    last_error_at = CASE WHEN p_success THEN NULL ELSE now() END,
    last_success_at = CASE WHEN p_success THEN now() ELSE last_success_at END,
    updated_at = now()
  WHERE mailbox = p_mailbox AND lock_token = p_lock_token;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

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
  v_updated integer;
BEGIN
  UPDATE public.imap_sync_cursor
  SET
    uidvalidity = p_uidvalidity,
    uidnext_observed = p_uidnext,
    last_examined_at = now(),
    updated_at = now()
  WHERE mailbox = p_mailbox AND lock_token = p_lock_token;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.advance_imap_cursor(
  p_mailbox text,
  p_lock_token uuid,
  p_uidvalidity bigint,
  p_uid bigint
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.imap_sync_cursor
  SET last_processed_uid = GREATEST(last_processed_uid, p_uid),
      updated_at = now()
  WHERE mailbox = p_mailbox
    AND lock_token = p_lock_token
    AND uidvalidity = p_uidvalidity;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.process_imap_message(
  p_mailbox text,
  p_uidvalidity bigint,
  p_uid bigint,
  p_message jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_existing public.imap_processed_messages;
  v_message_id text := NULLIF(lower(trim(p_message->>'message_id')), '');
  v_in_reply_to text := NULLIF(lower(trim(p_message->>'in_reply_to')), '');
  v_references text[] := ARRAY(
    SELECT lower(trim(value))
    FROM jsonb_array_elements_text(COALESCE(p_message->'references', '[]'::jsonb))
    WHERE trim(value) <> ''
  );
  v_sender text := NULLIF(lower(trim(p_message->>'sender_email')), '');
  v_sender_name text := NULLIF(trim(p_message->>'sender_name'), '');
  v_subject text := left(COALESCE(NULLIF(trim(p_message->>'subject'), ''), 'Sin asunto'), 255);
  v_text text := COALESCE(p_message->>'text_body', '');
  v_html text := NULLIF(p_message->>'html_body', '');
  v_date timestamptz := NULLIF(p_message->>'message_date', '')::timestamptz;
  v_size integer := NULLIF(p_message->>'size_bytes', '')::integer;
  v_ticket public.tickets;
  v_comment_id uuid;
  v_ticket_id uuid;
  v_thread_ticket_count integer;
  v_ticket_number text;
  v_category_id uuid;
  v_client_id uuid;
  v_contact_id uuid;
  v_outcome text;
  v_status text;
  v_closed_days integer;
BEGIN
  IF p_mailbox IS NULL OR p_uidvalidity IS NULL OR p_uid IS NULL OR p_uid <= 0 THEN
    RAISE EXCEPTION 'Identidad IMAP inválida' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('imap-message:' || p_mailbox, 0));

  SELECT * INTO v_existing
  FROM public.imap_processed_messages
  WHERE mailbox = p_mailbox AND uidvalidity = p_uidvalidity AND uid = p_uid
  FOR UPDATE;

  IF FOUND AND v_existing.status IN ('processed', 'skipped', 'duplicate') THEN
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'outcome', v_existing.outcome,
      'ticket_id', v_existing.ticket_id,
      'ticket_number', v_existing.ticket_number,
      'ticket_comment_id', v_existing.ticket_comment_id
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.imap_excluded_message_ids
    WHERE message_id = v_message_id AND v_message_id IS NOT NULL
  ) THEN
    INSERT INTO public.imap_processed_messages (
      mailbox, uidvalidity, uid, message_id, in_reply_to, references_ids,
      status, outcome, sender_email, subject, message_date, size_bytes
    )
    VALUES (
      p_mailbox, p_uidvalidity, p_uid, v_message_id, v_in_reply_to, v_references,
      'skipped', 'excluded_message_id', v_sender, v_subject, v_date, v_size
    )
    ON CONFLICT (mailbox, uidvalidity, uid) DO UPDATE SET
      status = 'skipped', outcome = 'excluded_message_id',
      processed_at = now(), attempts = public.imap_processed_messages.attempts + 1;
    RETURN jsonb_build_object('status', 'skipped', 'outcome', 'excluded_message_id');
  END IF;

  IF v_existing.id IS NULL THEN
    IF v_message_id IS NOT NULL AND EXISTS (
      SELECT 1
      FROM public.imap_processed_messages pm
      WHERE pm.message_id = v_message_id
        AND pm.status IN ('processed', 'skipped')
    ) THEN
      INSERT INTO public.imap_processed_messages (
        mailbox, uidvalidity, uid, message_id, in_reply_to, references_ids,
        status, outcome, sender_email, subject, message_date, size_bytes
      )
      VALUES (
        p_mailbox, p_uidvalidity, p_uid, v_message_id, v_in_reply_to, v_references,
        'duplicate', 'message_id_repeated', v_sender, v_subject, v_date, v_size
      )
      ON CONFLICT (mailbox, uidvalidity, uid) DO UPDATE SET
        status = 'duplicate', outcome = 'message_id_repeated',
        processed_at = now(), attempts = public.imap_processed_messages.attempts + 1;
      RETURN jsonb_build_object('status', 'duplicate', 'outcome', 'message_id_repeated');
    END IF;

    INSERT INTO public.imap_processed_messages (
      mailbox, uidvalidity, uid, message_id, in_reply_to, references_ids,
      status, sender_email, subject, message_date, size_bytes, claimed_at
    )
    VALUES (
      p_mailbox, p_uidvalidity, p_uid, v_message_id, v_in_reply_to, v_references,
      'processing', v_sender, v_subject, v_date, v_size, now()
    )
    RETURNING * INTO v_existing;
  ELSE
    UPDATE public.imap_processed_messages
    SET status = 'processing', attempts = attempts + 1, claimed_at = now(),
        error_stage = NULL, error_message = NULL, processed_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_existing;
  END IF;

  SELECT count(DISTINCT pm.ticket_id)::integer, min(pm.ticket_id::text)::uuid
  INTO v_thread_ticket_count, v_ticket_id
  FROM public.imap_processed_messages pm
  WHERE pm.ticket_id IS NOT NULL
    AND (
      (v_in_reply_to IS NOT NULL AND pm.message_id = v_in_reply_to)
      OR (cardinality(v_references) > 0 AND pm.message_id = ANY(v_references))
    );

  IF v_thread_ticket_count > 1 THEN
    UPDATE public.imap_processed_messages
    SET status = 'error',
        error_stage = 'threading',
        error_message = 'Referencias de correo asociadas a más de un ticket',
        processed_at = now(),
        claimed_at = NULL
    WHERE id = v_existing.id;
    RETURN jsonb_build_object(
      'status', 'error',
      'error_stage', 'threading',
      'error_message', 'Referencias de correo ambiguas'
    );
  END IF;

  IF v_ticket_id IS NOT NULL THEN
    SELECT * INTO v_ticket
    FROM public.tickets
    WHERE id = v_ticket_id
    FOR UPDATE;

    INSERT INTO public.ticket_comments (
      ticket_id, user_id, comment, is_internal
    )
    VALUES (
      v_ticket.id, NULL,
      format(
        '**Respuesta por correo de:** %s%s%s',
        COALESCE(v_sender, 'remitente desconocido'),
        E'\n\n',
        left(COALESCE(NULLIF(v_text, ''), 'Respuesta por correo sin contenido de texto'), 50000)
      ),
      false
    )
    RETURNING id INTO v_comment_id;

    INSERT INTO public.ticket_history (
      ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle,
      comment_id, metadata
    )
    VALUES (
      v_ticket.id, NULL, COALESCE(v_sender, v_sender_name, 'correo'),
      'email', 'comentario',
      format('Respuesta por correo de %s', COALESCE(v_sender, 'remitente desconocido')),
      v_comment_id,
      jsonb_build_object(
        'canal', 'imap', 'message_id', v_message_id,
        'in_reply_to', v_in_reply_to, 'references', to_jsonb(v_references)
      )
    );

    IF v_ticket.status::text = 'cerrado' THEN
      v_closed_days := floor(
        extract(epoch FROM (now() - COALESCE(v_ticket.closed_at, v_ticket.updated_at)))
        / 86400
      )::integer;
      IF v_closed_days <= 30 THEN
        UPDATE public.tickets
        SET status = 'abierto', closed_at = NULL
        WHERE id = v_ticket.id;
        INSERT INTO public.ticket_history (
          ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle,
          campo, valor_anterior, valor_nuevo, metadata
        )
        VALUES (
          v_ticket.id, NULL, COALESCE(v_sender, 'correo'), 'email', 'reapertura',
          'Ticket reabierto por respuesta IMAP', 'status', 'cerrado', 'abierto',
          jsonb_build_object('canal', 'imap', 'message_id', v_message_id)
        );
        v_outcome := 'reopened';
      ELSE
        v_outcome := 'comment_added';
      END IF;
    ELSE
      v_outcome := 'comment_added';
    END IF;

    v_status := 'processed';
    v_ticket_number := v_ticket.ticket_number;
  ELSE
    SELECT id INTO v_client_id
    FROM public.helpdesk_clients
    WHERE lower(email) = v_sender
    LIMIT 1;

    SELECT id INTO v_contact_id
    FROM public.contacts
    WHERE lower(email) = v_sender AND is_active = true
    ORDER BY created_at
    LIMIT 1;

    SELECT id INTO v_category_id
    FROM public.ticket_categories
    ORDER BY created_at NULLS LAST, name
    LIMIT 1;

    INSERT INTO public.tickets (
      title, description, description_html, status, priority, category_id,
      client_id, contact_id, sender_email, sender_name, channel, source_ref
    )
    VALUES (
      v_subject,
      format(
        '**Recibido por IMAP de:** %s%s%s',
        COALESCE(v_sender, 'remitente desconocido'),
        E'\n\n',
        left(COALESCE(NULLIF(v_text, ''), 'Correo sin contenido de texto'), 100000)
      ),
      v_html,
      'nuevo', 'media', v_category_id, v_client_id, v_contact_id,
       v_sender, v_sender_name, 'email',
       format('imap:%s:%s:%s', p_mailbox, p_uidvalidity, p_uid)
    )
    RETURNING id, ticket_number INTO v_ticket_id, v_ticket_number;

    INSERT INTO public.ticket_history (
      ticket_id, user_id, actor_nombre, actor_tipo, accion, detalle, metadata
    )
    VALUES (
      v_ticket_id, NULL, COALESCE(v_sender, v_sender_name, 'correo'), 'email',
      'creado', format('Ticket creado por correo IMAP de %s', COALESCE(v_sender, 'remitente desconocido')),
      jsonb_build_object(
        'canal', 'imap', 'message_id', v_message_id,
        'in_reply_to', v_in_reply_to, 'references', to_jsonb(v_references)
      )
    );
    v_outcome := 'ticket_created';
    v_status := 'processed';
  END IF;

  UPDATE public.imap_processed_messages
  SET status = v_status, outcome = v_outcome, ticket_id = v_ticket_id,
      ticket_comment_id = v_comment_id, ticket_number = v_ticket_number,
      processed_at = now(), claimed_at = NULL
  WHERE id = v_existing.id;

  RETURN jsonb_build_object(
    'status', v_status, 'outcome', v_outcome, 'ticket_id', v_ticket_id,
    'ticket_number', v_ticket_number, 'ticket_comment_id', v_comment_id
  );
EXCEPTION WHEN OTHERS THEN
  IF v_existing.id IS NOT NULL THEN
    UPDATE public.imap_processed_messages
    SET status = 'error', error_stage = 'database',
        error_message = left(SQLERRM, 1000), processed_at = now(),
        claimed_at = NULL
    WHERE id = v_existing.id;
  END IF;
  RETURN jsonb_build_object(
    'status', 'error',
    'error_stage', 'database',
    'error_message', left(SQLERRM, 1000)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_inbound_message(
  p_message_id text,
  p_channel text,
  p_stale_seconds integer DEFAULT 900
)
RETURNS TABLE (
  claimed boolean,
  status text,
  ticket_id uuid,
  ticket_comment_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_message_id text := NULLIF(lower(trim(p_message_id)), '');
  v_channel text := lower(trim(p_channel));
  v_stale_seconds integer := greatest(60, least(p_stale_seconds, 3600));
BEGIN
  IF v_message_id IS NULL OR v_channel NOT IN ('imap', 'resend') THEN
    RAISE EXCEPTION 'Identidad de correo o canal inválido'
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.inbound_message_claims (message_id, channel)
  VALUES (v_message_id, v_channel)
  ON CONFLICT (message_id) DO NOTHING;

  IF FOUND THEN
    RETURN QUERY SELECT true, 'processing'::text, NULL::uuid, NULL::uuid;
    RETURN;
  END IF;

  UPDATE public.inbound_message_claims c
  SET channel = v_channel,
      status = 'processing',
      attempts = c.attempts + 1,
      claimed_at = now(),
      completed_at = NULL,
      last_error = NULL,
      updated_at = now()
  WHERE c.message_id = v_message_id
    AND (
      c.status = 'error'
      OR (
        c.status = 'processing'
        AND c.claimed_at < now() - make_interval(secs => v_stale_seconds)
      )
    )
  RETURNING true, c.status, c.ticket_id, c.ticket_comment_id
  INTO claimed, status, ticket_id, ticket_comment_id;

  IF FOUND THEN
    RETURN NEXT;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT false, c.status, c.ticket_id, c.ticket_comment_id
  FROM public.inbound_message_claims c
  WHERE c.message_id = v_message_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_inbound_message(
  p_message_id text,
  p_channel text,
  p_ticket_id uuid DEFAULT NULL,
  p_ticket_comment_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated integer;
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.inbound_attachment_receipts
    WHERE message_id = lower(trim(p_message_id))
      AND status <> 'metadata_saved'
  ) THEN
    RETURN false;
  END IF;

  UPDATE public.inbound_message_claims
  SET status = 'processed',
      ticket_id = COALESCE(p_ticket_id, ticket_id),
      ticket_comment_id = COALESCE(p_ticket_comment_id, ticket_comment_id),
      completed_at = now(),
      updated_at = now(),
      last_error = NULL
  WHERE message_id = lower(trim(p_message_id))
    AND channel = lower(trim(p_channel))
    AND status = 'processing';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.fail_inbound_message(
  p_message_id text,
  p_channel text,
  p_error text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.inbound_message_claims
  SET status = 'error',
      last_error = left(p_error, 1000),
      updated_at = now()
  WHERE message_id = lower(trim(p_message_id))
    AND channel = lower(trim(p_channel))
    AND status = 'processing';
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated = 1;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_imap_sync(text, text, integer, text, uuid, integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_imap_sync(text, uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_imap_observation(text, uuid, bigint, bigint)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.advance_imap_cursor(text, uuid, bigint, bigint)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_imap_message(text, bigint, bigint, jsonb)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_inbound_message(text, text, integer)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_inbound_message(text, text, uuid, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_inbound_message(text, text, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_imap_sync(text, text, integer, text, uuid, integer)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.release_imap_sync(text, uuid, boolean, text)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.update_imap_observation(text, uuid, bigint, bigint)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.advance_imap_cursor(text, uuid, bigint, bigint)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.process_imap_message(text, bigint, bigint, jsonb)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_inbound_message(text, text, integer)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_inbound_message(text, text, uuid, uuid)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_inbound_message(text, text, text)
  TO service_role;

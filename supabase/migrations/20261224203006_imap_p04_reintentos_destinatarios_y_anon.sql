-- ============================================================================
-- P0.4 — Cierre de brechas IMAP: reintentos idempotentes, destinatarios y
-- normalización de anon.
--
-- Correcciones (entorno LOCAL; nada aplicado a producción):
--
--   H-03  Reintento idempotente tras fallo parcial. Si un mensaje ya creó (o
--         actualizó) su ticket y el intento quedó en 'error' (p. ej. porque un
--         adjunto no pudo subirse), el reintento  DEBE reutilizar el ticket
--         existente (imap_processed_messages.ticket_id) en vez de crear un
--         segundo ticket. Antes, process_imap_message volvía a crear ticket.
--
--   H-02  Destinatarios. Se persisten los destinatarios (To/Cc) del correo
--         dentro del metadata de ticket_history (tickets no tiene columnas
--         propias para destinatarios). La Edge pasa p_message->>'to'/'cc'.
--
--   H-01  Normalización de `anon`: revoca privilegios que 20261209153052
--         otorgó con GRANT ALL a anon sobre las 5 tablas del Help Desk. Así
--         la validación de R4 (20261224000000) puede ejecutarse.
--
-- Depende de: 20261224004703 (process_imap_message), 20261209153052 (GRANT ALL
-- a anon) y 20261224000000 (R4).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) H-03 + H-02: process_imap_message
-- ----------------------------------------------------------------------------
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
  v_recipients jsonb := jsonb_build_object(
    'to', COALESCE(p_message->'to', '[]'::jsonb),
    'cc', COALESCE(p_message->'cc', '[]'::jsonb)
  );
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

  -- H-03: reintento tras fallo parcial (p. ej. adjunto no subido). El intento
  -- anterior ya dejó ticket_id en esta fila: reutilizarlo y NO crear un
  -- segundo ticket. La Edge continuará con los adjuntos pendientes.
  IF v_existing.id IS NOT NULL AND v_existing.status = 'error'
     AND v_existing.ticket_id IS NOT NULL THEN
    UPDATE public.imap_processed_messages
    SET status = 'processed',
        attempts = attempts + 1,
        claimed_at = now(),
        error_stage = NULL,
        error_message = NULL,
        processed_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_existing;

    SELECT ticket_number INTO v_ticket_number
    FROM public.tickets
    WHERE id = v_existing.ticket_id;

    RETURN jsonb_build_object(
      'status', 'processed',
      'outcome', COALESCE(v_existing.outcome, 'ticket_created'),
      'ticket_id', v_existing.ticket_id,
      'ticket_number', v_ticket_number,
      'ticket_comment_id', v_existing.ticket_comment_id,
      'recovered', true
    );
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
      ) || v_recipients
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
      ) || v_recipients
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

-- ----------------------------------------------------------------------------
-- 2) H-01: normalización de anon (para que R4 sea aplicable).
--    Revoca los privilegios que 20261209153052 dio a anon con GRANT ALL.
-- ----------------------------------------------------------------------------
REVOKE ALL ON public.ticket_comments    FROM anon;
REVOKE ALL ON public.ticket_history     FROM anon;
REVOKE ALL ON public.ticket_attachments FROM anon;
REVOKE ALL ON public.contacts           FROM anon;
REVOKE ALL ON public.helpdesk_clients   FROM anon;

-- Verificación rápida: anon no debe conservar privilegios en esas 5 tablas.
DO $$
DECLARE
  v_con_priv text;
BEGIN
  SELECT string_agg(DISTINCT table_name, ', ')
  INTO v_con_priv
  FROM information_schema.table_privileges
  WHERE grantee = 'anon'
    AND table_schema = 'public'
    AND table_name IN ('ticket_comments','ticket_history','ticket_attachments',
                       'contacts','helpdesk_clients');

  IF v_con_priv IS NOT NULL THEN
    RAISE EXCEPTION 'P0.4: anon aún conserva privilegios sobre: %', v_con_priv;
  END IF;
END $$;

COMMENT ON FUNCTION public.process_imap_message(text, bigint, bigint, jsonb) IS
  'Procesa un mensaje IMAP (ticket/comment + historial). P0.4: reintento idempotente '
  '(reutiliza ticket_id si el intento previo quedó en error) y persiste destinatarios '
  '(to/cc) en ticket_history.metadata.';

NOTIFY pgrst, 'reload schema';

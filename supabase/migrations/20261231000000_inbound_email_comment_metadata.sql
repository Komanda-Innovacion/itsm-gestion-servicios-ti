-- ----------------------------------------------------------------------------
-- Metadatos de origen en comentarios de correo entrante
--
-- Las respuestas por correo se guardan ahora con el texto limpio (sin el
-- prefijo técnico `**Respuesta por correo de:**`, sin historial citado y sin
-- comentarios HTML). El origen, remitente, email_id y el historial citado se
-- conservan en `ticket_comments.metadata` para mantener la clasificación de
-- interacciones y el toggle de historial en la UI.
--
-- Idempotente: no modifica datos existentes y solo agrega columna/funciones.
-- ----------------------------------------------------------------------------

ALTER TABLE public.ticket_comments
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.ticket_comments.metadata IS
  'Metadatos técnicos del comentario (origen email, email_id, sender_email, quoted_text). No se muestra como texto visible.';

-- Clasificación de comentarios con metadata de origen. Mantiene la firma
-- anterior de 4 argumentos para llamadas históricas y añade una variante con
-- metadata para los triggers de captura.
CREATE OR REPLACE FUNCTION public.clasificar_comentario_interaccion_metadata(
  p_ticket_id uuid,
  p_user_id uuid,
  p_is_internal boolean,
  p_comment text,
  p_metadata jsonb
)
RETURNS TABLE (speaker_role text, channel text, source_message_id text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_rol text;
  v_email text := COALESCE(
    public.extraer_email_correo_entrante(p_comment),
    NULLIF(lower(btrim(COALESCE(p_metadata->>'sender_email', ''))), '')
  );
  v_message_id text := COALESCE(
    public.extraer_email_id_comentario(p_comment),
    NULLIF(btrim(COALESCE(p_metadata->>'email_id', '')), '')
  );
  v_origen text := lower(btrim(COALESCE(
    p_metadata->>'origen',
    p_metadata->>'origin',
    p_metadata->>'source',
    ''
  )));
  v_canal_meta text := lower(btrim(COALESCE(p_metadata->>'canal', '')));
  v_es_correo boolean := v_origen = 'email'
    OR v_canal_meta IN ('email-inbound', 'imap')
    OR v_email IS NOT NULL;
  v_match boolean := false;
  v_autor_email text;
BEGIN
  IF COALESCE(p_is_internal, false) THEN
    IF p_user_id IS NULL THEN
      RETURN QUERY SELECT 'system'::text, 'manual'::text, v_message_id;
    ELSE
      RETURN QUERY SELECT 'internal'::text, 'manual'::text, v_message_id;
    END IF;
    RETURN;
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT p.role::text INTO v_rol FROM public.profiles p WHERE p.id = p_user_id;
    IF v_rol IN ('admin', 'owner', 'tecnico') THEN
      RETURN QUERY SELECT 'agent'::text, 'manual'::text, v_message_id;
    ELSIF v_rol = 'read_only' THEN
      SELECT lower(btrim(COALESCE(
        (SELECT u.email FROM auth.users u WHERE u.id = p_user_id),
        CASE WHEN p_user_id = auth.uid() THEN auth.jwt() ->> 'email' ELSE NULL END,
        (SELECT p.username FROM public.profiles p
          WHERE p.id = p_user_id AND position('@' in COALESCE(p.username, '')) > 1)
      ))) INTO v_autor_email;

      IF v_autor_email IS NOT NULL AND v_autor_email <> '' THEN
        SELECT EXISTS (
          SELECT 1
          FROM public.tickets t
          LEFT JOIN public.helpdesk_clients hc ON hc.id = t.client_id
          WHERE t.id = p_ticket_id
            AND (
              lower(btrim(COALESCE(hc.email, ''))) = v_autor_email
              OR lower(btrim(COALESCE(t.sender_email, ''))) = v_autor_email
            )
        ) INTO v_match;
      END IF;

      IF v_match THEN
        RETURN QUERY SELECT 'customer'::text, 'manual'::text, v_message_id;
      ELSE
        RETURN QUERY SELECT 'unknown'::text, 'manual'::text, v_message_id;
      END IF;
    ELSE
      RETURN QUERY SELECT 'unknown'::text, 'manual'::text, v_message_id;
    END IF;
    RETURN;
  END IF;

  -- Correo entrante: el remitente viene en metadata (o en el prefijo legado).
  IF v_es_correo THEN
    IF v_email IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1
        FROM public.tickets t
        LEFT JOIN public.helpdesk_clients hc ON hc.id = t.client_id
        LEFT JOIN public.contacts c ON c.id = t.contact_id
        WHERE t.id = p_ticket_id
          AND v_email IN (
            lower(COALESCE(t.sender_email, '')),
            lower(COALESCE(hc.email, '')),
            lower(COALESCE(c.email, ''))
          )
      ) INTO v_match;
      IF v_match THEN
        RETURN QUERY SELECT 'customer'::text, 'email'::text, v_message_id;
      ELSE
        RETURN QUERY SELECT 'unknown'::text, 'email'::text, v_message_id;
      END IF;
    ELSE
      RETURN QUERY SELECT 'unknown'::text, 'email'::text, v_message_id;
    END IF;
    RETURN;
  END IF;

  IF COALESCE(p_comment, '') ~* '(actualización automática|verificación automática|\[endpoint:)' THEN
    RETURN QUERY SELECT 'system'::text, 'manual'::text, v_message_id;
    RETURN;
  END IF;

  RETURN QUERY SELECT 'unknown'::text, 'manual'::text, v_message_id;
END;
$$;

REVOKE ALL ON FUNCTION public.clasificar_comentario_interaccion_metadata(uuid, uuid, boolean, text, jsonb)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_ticket_comments_interaccion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cls record;
BEGIN
  SELECT * INTO v_cls
  FROM public.clasificar_comentario_interaccion_metadata(
    NEW.ticket_id, NEW.user_id, NEW.is_internal, NEW.comment, NEW.metadata
  );

  PERFORM public.registrar_customer_interaction(
    NEW.ticket_id,
    'ticket_comment',
    NEW.id,
    v_cls.speaker_role,
    v_cls.channel,
    v_cls.source_message_id,
    NEW.user_id,
    COALESCE(NEW.created_at, now()),
    NEW.comment
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_ticket_comments_interaccion_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cls record;
BEGIN
  SELECT * INTO v_cls
  FROM public.clasificar_comentario_interaccion_metadata(
    NEW.ticket_id, NEW.user_id, NEW.is_internal, NEW.comment, NEW.metadata
  );
  PERFORM public.registrar_customer_interaction(
    NEW.ticket_id,
    'ticket_comment',
    NEW.id,
    v_cls.speaker_role,
    v_cls.channel,
    v_cls.source_message_id,
    NEW.user_id,
    COALESCE(NEW.created_at, now()),
    NEW.comment
  );
  RETURN NEW;
END;
$$;

NOTIFY pgrst, 'reload schema';

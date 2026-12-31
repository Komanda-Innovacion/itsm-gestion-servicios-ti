-- ============================================================================
-- Portal de Soporte: privacidad de análisis para clientes y captura de
-- experiencia en tickets/comentarios originados en el portal
-- ============================================================================
--
-- OBJETIVOS
--   1. Los clientes del portal NO deben ver análisis de sentimiento ni el
--      análisis de respuestas de agentes. La lectura de `ticket_sentiment`
--      queda reservada al staff interno (admin/owner/tecnico/auditor).
--      Las tablas de Customer Experience ya eran staff-only; se conserva esa
--      restricción y la timeline también valida staff internamente.
--   2. El sistema SÍ debe analizar:
--        · la descripción inicial y respuestas del cliente en tickets
--          creados desde el Portal de Soporte (B2B/contactos), y
--        · las respuestas de los agentes en esos mismos tickets.
--      Se amplía la clasificación de identidad para reconocer contactos B2B
--      (`tickets.contact_id -> contacts.email`) además de `helpdesk_clients`
--      y `tickets.sender_email`.
--   3. Backfill acotado e idempotente: reclasifica únicamente interacciones
--      faltantes o con `speaker_role = 'unknown'` de tickets de portal, sin
--      tocar análisis vigentes ni datos de IMAP/llamadas.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Ocultar análisis de sentimiento/agentes a clientes del portal
-- ----------------------------------------------------------------------------
-- La política anterior heredaba `portal_can_view_ticket`, lo que permitía a
-- un contacto cliente leer el análisis de sus propios tickets. Ahora solo el
-- staff interno puede leer `ticket_sentiment`.
DROP POLICY IF EXISTS ts_select ON public.ticket_sentiment;
CREATE POLICY ts_select ON public.ticket_sentiment
  FOR SELECT
  TO authenticated
  USING ((SELECT public.portal_is_support_staff()));

-- ----------------------------------------------------------------------------
-- 2. Clasificación de comentarios: reconocer contactos B2B como cliente
-- ----------------------------------------------------------------------------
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
      -- Respuesta de agente (también aplica a tickets creados en el portal).
      RETURN QUERY SELECT 'agent'::text, 'manual'::text, v_message_id;
    ELSIF v_rol = 'read_only' THEN
      -- `read_only` es un rol interno (no implica cliente). Solo se clasifica
      -- como customer si la identidad del autor coincide con el cliente legacy,
      -- el contacto B2B del ticket o el remitente de correo.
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
          LEFT JOIN public.contacts c ON c.id = t.contact_id
          WHERE t.id = p_ticket_id
            AND (
              lower(btrim(COALESCE(hc.email, ''))) = v_autor_email
              OR lower(btrim(COALESCE(c.email, ''))) = v_autor_email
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
      -- Auditor (solo lectura) o cualquier rol inesperado: no es voz del
      -- cliente ni respuesta operativa de agente; se excluye del análisis.
      RETURN QUERY SELECT 'unknown'::text, 'manual'::text, v_message_id;
    END IF;
    RETURN;
  END IF;

  -- user_id NULL: los comentarios de correo entrante (Resend/IMAP) traen el
  -- remitente en metadata (o en el prefijo legado). Solo se marca `customer`
  -- si coincide con el remitente/cliente/contacto del ticket.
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

-- Firma histórica de 4 argumentos: delega en la versión con metadata para
-- conservar compatibilidad con backfills y llamadas existentes.
CREATE OR REPLACE FUNCTION public.clasificar_comentario_interaccion(
  p_ticket_id uuid,
  p_user_id uuid,
  p_is_internal boolean,
  p_comment text
)
RETURNS TABLE (speaker_role text, channel text, source_message_id text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT *
  FROM public.clasificar_comentario_interaccion_metadata(
    p_ticket_id, p_user_id, p_is_internal, p_comment, '{}'::jsonb
  );
$$;

REVOKE ALL ON FUNCTION public.clasificar_comentario_interaccion(uuid, uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Clasificación de la descripción inicial: contactos B2B = customer
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.clasificar_descripcion_ticket(p_ticket public.tickets)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_rol text;
  v_autor_email text;
  v_match boolean := false;
BEGIN
  -- Correo entrante real: el contenido es del remitente externo.
  IF p_ticket.channel::text = 'email'
     AND NULLIF(btrim(COALESCE(p_ticket.sender_email, '')), '') IS NOT NULL THEN
    RETURN 'customer';
  END IF;

  -- Captura explícita (ticket manual o llamada registrada): solo personal
  -- interno (admin/owner/tecnico) puede declarar la descripción como voz del
  -- cliente, comunicación del agente o nota interna. Sin campos explícitos
  -- (ambos NULL) se conserva la regla de identidad para tickets del Portal.
  IF p_ticket.channel::text IN ('manual', 'phone') THEN
    IF p_ticket.interaction_role IS NOT NULL
       OR p_ticket.interaction_channel IS NOT NULL THEN
      IF p_ticket.created_by IS NOT NULL THEN
        SELECT p.role::text INTO v_rol
        FROM public.profiles p
        WHERE p.id = p_ticket.created_by;
      END IF;

      IF v_rol IN ('admin', 'owner', 'tecnico') THEN
        IF p_ticket.interaction_role = 'internal' THEN
          RETURN 'internal';
        END IF;
        IF p_ticket.interaction_role IN ('customer', 'agent')
           AND p_ticket.interaction_channel IN ('email', 'phone', 'manual', 'in_person', 'whatsapp') THEN
          RETURN p_ticket.interaction_role;
        END IF;
      END IF;

      -- Declaración incompleta o hecha por un usuario no staff: no se
      -- interpreta como voz del cliente ni se infiere por contenido.
      RETURN 'unknown';
    END IF;

    -- Ambos campos NULL: continúa al bloque común de identidad.
  END IF;

  -- Ticket creado por un usuario: staff = borrador/no es voz auténtica del
  -- cliente. `read_only` solo es cliente si su identidad coincide con el
  -- cliente legacy, el contacto B2B del ticket o su remitente.
  IF p_ticket.created_by IS NOT NULL THEN
    SELECT p.role::text INTO v_rol FROM public.profiles p WHERE p.id = p_ticket.created_by;
    IF v_rol = 'read_only' THEN
      SELECT lower(btrim(COALESCE(
        (SELECT u.email FROM auth.users u WHERE u.id = p_ticket.created_by),
        CASE WHEN p_ticket.created_by = auth.uid() THEN auth.jwt() ->> 'email' ELSE NULL END,
        (SELECT p.username FROM public.profiles p
          WHERE p.id = p_ticket.created_by AND position('@' in COALESCE(p.username, '')) > 1)
      ))) INTO v_autor_email;

      IF v_autor_email IS NOT NULL AND v_autor_email <> '' THEN
        SELECT (
          EXISTS (
            SELECT 1 FROM public.helpdesk_clients hc
            WHERE hc.id = p_ticket.client_id
              AND lower(btrim(COALESCE(hc.email, ''))) = v_autor_email
          )
          OR EXISTS (
            SELECT 1 FROM public.contacts c
            WHERE c.id = p_ticket.contact_id
              AND lower(btrim(COALESCE(c.email, ''))) = v_autor_email
          )
          OR lower(btrim(COALESCE(p_ticket.sender_email, ''))) = v_autor_email
        ) INTO v_match;
      END IF;

      IF v_match THEN
        RETURN 'customer';
      END IF;
    END IF;
    RETURN 'unknown';
  END IF;

  RETURN 'unknown';
END;
$$;

REVOKE ALL ON FUNCTION public.clasificar_descripcion_ticket(public.tickets)
  FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Backfill acotado e idempotente de tickets/comentarios del portal
--    Solo reencola interacciones faltantes o clasificadas como `unknown`.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_comment record;
  v_cls record;
  v_channel text;
  v_message_id text;
  v_tickets integer := 0;
  v_comments integer := 0;
BEGIN
  FOR v_ticket IN
    SELECT t.*
    FROM public.tickets t
    WHERE t.created_by IS NOT NULL
      AND (t.contact_id IS NOT NULL OR t.client_id IS NOT NULL OR NULLIF(btrim(COALESCE(t.sender_email, '')), '') IS NOT NULL)
      AND public.clasificar_descripcion_ticket(t) = 'customer'
      AND (
        NOT EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_description'
            AND ci.source_id = t.id
        )
        OR EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_description'
            AND ci.source_id = t.id
            AND ci.speaker_role = 'unknown'
        )
      )
  LOOP
    v_channel := CASE
      WHEN v_ticket.channel::text = 'email' THEN 'email'
      WHEN v_ticket.channel::text = 'phone' THEN 'phone'
      WHEN v_ticket.channel::text = 'manual'
        AND v_ticket.interaction_channel IN ('email', 'phone', 'manual', 'in_person', 'whatsapp')
        THEN v_ticket.interaction_channel
      WHEN v_ticket.channel::text = 'manual' THEN 'manual'
      WHEN v_ticket.channel::text IN ('in_person', 'whatsapp') THEN v_ticket.channel::text
      ELSE 'manual'
    END;
    v_message_id := COALESCE(
      public.extraer_email_id_comentario(v_ticket.description),
      NULLIF(v_ticket.source_ref, '')
    );

    PERFORM public.registrar_customer_interaction(
      v_ticket.id,
      'ticket_description',
      v_ticket.id,
      'customer',
      v_channel,
      v_message_id,
      v_ticket.created_by,
      COALESCE(v_ticket.created_at, now()),
      v_ticket.description
    );
    v_tickets := v_tickets + 1;
  END LOOP;

  FOR v_comment IN
    SELECT tc.id, tc.ticket_id, tc.user_id, tc.comment, tc.is_internal, tc.metadata, tc.created_at
    FROM public.ticket_comments tc
    JOIN public.tickets t ON t.id = tc.ticket_id
    WHERE tc.is_internal = false
      AND (t.contact_id IS NOT NULL OR t.client_id IS NOT NULL OR NULLIF(btrim(COALESCE(t.sender_email, '')), '') IS NOT NULL)
      AND (
        NOT EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_comment'
            AND ci.source_id = tc.id
        )
        OR EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_comment'
            AND ci.source_id = tc.id
            AND ci.speaker_role = 'unknown'
        )
      )
  LOOP
    SELECT * INTO v_cls
    FROM public.clasificar_comentario_interaccion_metadata(
      v_comment.ticket_id,
      v_comment.user_id,
      v_comment.is_internal,
      v_comment.comment,
      v_comment.metadata
    );

    IF v_cls.speaker_role IN ('customer', 'agent') THEN
      PERFORM public.registrar_customer_interaction(
        v_comment.ticket_id,
        'ticket_comment',
        v_comment.id,
        v_cls.speaker_role,
        v_cls.channel,
        v_cls.source_message_id,
        v_comment.user_id,
        COALESCE(v_comment.created_at, now()),
        v_comment.comment
      );
      v_comments := v_comments + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Portal experience backfill: % tickets, % comentarios reclasificados',
    v_tickets, v_comments;
END $$;

NOTIFY pgrst, 'reload schema';

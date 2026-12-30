-- ============================================================================
-- Komanda Intelligence Dashboard — Normalización del catálogo oficial de canales
-- Fase 4.40 (migración local; NO ejecutada en producción)
-- ============================================================================
--
-- CATÁLOGO OFICIAL (5 valores internos):
--   email      -> Correo
--   phone      -> Llamada
--   manual     -> Manual
--   in_person  -> Presencial
--   whatsapp   -> WhatsApp
--
-- OBJETIVO
--   1. Admitir `manual` (y `email`) en `tickets.interaction_channel` y `manual`
--      en `customer_interactions.channel`, conservando los valores históricos
--      `ticket_comment` y `other` en los CHECK para no invalidar registros
--      existentes (no se ejecuta ningún UPDATE/backfill de datos históricos).
--   2. Los triggers y funciones de captura generan únicamente los cinco
--      valores oficiales para registros nuevos. Ningún comentario se convierte
--      automáticamente en correo ni en voz del cliente: el `speaker_role` se
--      mantiene independiente y los roles internal/system/unknown siguen
--      excluidos del análisis.
--   3. `registrar_customer_interaction` rechaza cualquier canal fuera del
--      catálogo oficial para nuevas capturas.
--
-- COMPATIBILIDAD HISTÓRICA
--   * `customer_interactions` puede conservar filas con channel `ticket_comment`
--     u `other` (lectura, métricas globales y timeline sin cambios).
--   * `tickets.interaction_channel` puede conservar `other`; la UI ya no lo
--     ofrece y la clasificación no lo considera declaración completa.
--   * No se modifican datos, RLS, políticas, privilegios de tablas, cron ni
--     Edge Functions. No se ejecuta `encolar_interacciones_historicas`.
--
-- ROLLBACK (documentado también en el informe)
--   Restaurar las definiciones previas de las funciones desde las migraciones
--   20261230150000/20261229180000 y los CHECK anteriores. No requiere tocar
--   datos porque la migración no modifica filas.
--
-- IDEMPOTENCIA: DROP ... IF EXISTS / CREATE OR REPLACE / validación por catálogo.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Constraints compatibles con el catálogo oficial y valores históricos
-- ----------------------------------------------------------------------------
ALTER TABLE public.customer_interactions
  DROP CONSTRAINT IF EXISTS customer_interactions_channel_check;

ALTER TABLE public.customer_interactions
  ADD CONSTRAINT customer_interactions_channel_check
  CHECK (channel IN (
    'email', 'phone', 'manual', 'in_person', 'whatsapp',
    -- Valores históricos de solo lectura/compatibilidad (no los genera la captura nueva)
    'ticket_comment', 'other'
  ));

ALTER TABLE public.tickets
  DROP CONSTRAINT IF EXISTS tickets_interaction_channel_check;

ALTER TABLE public.tickets
  ADD CONSTRAINT tickets_interaction_channel_check
  CHECK (
    interaction_channel IS NULL
    OR interaction_channel IN (
      'email', 'phone', 'manual', 'in_person', 'whatsapp',
      -- Valor histórico de solo lectura/compatibilidad
      'other'
    )
  );

COMMENT ON COLUMN public.customer_interactions.channel IS
  'Canal oficial de la interacción: email (Correo), phone (Llamada), manual (Manual), in_person (Presencial), whatsapp (WhatsApp). Valores históricos conservados sin convertir: ticket_comment, other.';
COMMENT ON COLUMN public.tickets.interaction_channel IS
  'Canal oficial de la comunicación documentada en un ticket manual: email, phone, manual, in_person o whatsapp. NULL = sin clasificar (no se infiere voz del cliente). Valor histórico conservado: other.';
COMMENT ON COLUMN public.tickets.interaction_role IS
  'Origen declarado de la descripción de un ticket manual: customer (comunicación del cliente documentada), agent (comunicación propia del agente), internal (nota interna administrativa). NULL = sin clasificar; no se analiza automáticamente.';

-- ----------------------------------------------------------------------------
-- 2. Clasificación de comentarios: el canal deja de ser `ticket_comment`
--    - Comentarios de correo identificados -> email (sin cambiar el rol).
--    - Resto de comentarios documentados en la plataforma -> manual.
--    - El rol (customer/agent/internal/system/unknown) se decide igual que
--      antes y sigue siendo independiente del canal.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.clasificar_comentario_interaccion(
  p_ticket_id uuid,
  p_user_id uuid,
  p_is_internal boolean,
  p_comment text
)
RETURNS TABLE (speaker_role text, channel text, source_message_id text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_rol text;
  v_email text := public.extraer_email_correo_entrante(p_comment);
  v_message_id text := public.extraer_email_id_comentario(p_comment);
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
      -- `read_only` es un rol interno (no implica cliente). Solo se clasifica
      -- como customer si la identidad del autor (email en auth.users / JWT /
      -- username-email de profile) coincide con el cliente del ticket o con
      -- su remitente de correo. Si no hay coincidencia, se excluye (unknown).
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
      -- Auditor (solo lectura) o cualquier rol inesperado: no es voz del
      -- cliente ni respuesta operativa de agente; se excluye del análisis.
      RETURN QUERY SELECT 'unknown'::text, 'manual'::text, v_message_id;
    END IF;
    RETURN;
  END IF;

  -- user_id NULL: los comentarios de correo entrante (Resend/IMAP) traen el
  -- remitente en el prefijo. Solo se marca `customer` si coincide con el
  -- remitente/cliente/contacto del ticket; si no, queda `unknown`.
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
    RETURN;
  END IF;

  IF COALESCE(p_comment, '') ~* '(actualización automática|verificación automática|\[endpoint:)' THEN
    RETURN QUERY SELECT 'system'::text, 'manual'::text, v_message_id;
    RETURN;
  END IF;

  RETURN QUERY SELECT 'unknown'::text, 'manual'::text, v_message_id;
END;
$$;

REVOKE ALL ON FUNCTION public.clasificar_comentario_interaccion(uuid, uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. Clasificación de la descripción del ticket (declaración explícita)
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

  -- Captura manual explícita: solo personal interno (admin/owner/tecnico)
  -- puede declarar la descripción como voz del cliente o comunicación del
  -- agente. Sin campos explícitos (ambos NULL) se conserva la regla previa
  -- de identidad para tickets creados por clientes `read_only` del Portal.
  IF p_ticket.channel::text = 'manual' THEN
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

    -- Ambos campos NULL: continúa al bloque común de identidad read_only.
  END IF;

  -- Ticket creado por un usuario: staff = borrador/no es voz auténtica del
  -- cliente. `read_only` solo es cliente si su identidad coincide con el
  -- cliente del ticket o con su remitente.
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
-- 4. Registro idempotente de interacciones (solo canales oficiales nuevos)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.registrar_customer_interaction(
  p_ticket_id uuid,
  p_source_type text,
  p_source_id uuid,
  p_speaker_role text,
  p_channel text,
  p_source_message_id text,
  p_author_user_id uuid,
  p_occurred_at timestamptz,
  p_content text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_hash text := public.hash_contenido_interaccion(p_content);
  v_content_length integer := char_length(public.normalizar_texto_interaccion(p_content));
  v_status text;
  v_eligible boolean := p_speaker_role IN ('customer', 'agent')
    AND v_content_length >= 2;
  v_ia_habilitada boolean := EXISTS (
    SELECT 1 FROM public.knowledge_config kc
    WHERE kc.clave = 'ia_experiencia_habilitado'
      AND lower(btrim(COALESCE(kc.valor, ''))) = 'true'
  );
  v_id uuid;
  v_current_status text;
  v_prompt_version text;
  v_schema_version text;
  v_sanitizer_version text;
  v_tiene_analisis_vigente boolean;
BEGIN
  -- Función interna (solo owner postgres, triggers y funciones SECURITY
  -- DEFINER). No se expone por PostgREST: el EXECUTE está revocado de
  -- PUBLIC/anon/authenticated y no se concede a service_role.
  IF p_ticket_id IS NULL OR p_source_id IS NULL THEN
    RAISE EXCEPTION 'Interacción de experiencia sin ticket o fuente' USING ERRCODE = '22023';
  END IF;
  IF p_source_type NOT IN ('ticket_description', 'ticket_comment', 'phone_call') THEN
    RAISE EXCEPTION 'source_type inválido: %', p_source_type USING ERRCODE = '22023';
  END IF;
  IF p_channel NOT IN ('email', 'phone', 'manual', 'in_person', 'whatsapp') THEN
    RAISE EXCEPTION 'channel inválido: % (permitidos: email, phone, manual, in_person, whatsapp)', p_channel USING ERRCODE = '22023';
  END IF;
  IF p_speaker_role NOT IN ('customer', 'agent', 'system', 'internal', 'unknown') THEN
    RAISE EXCEPTION 'speaker_role inválido: %', p_speaker_role USING ERRCODE = '22023';
  END IF;
  IF p_source_type = 'ticket_description' AND p_source_id <> p_ticket_id THEN
    RAISE EXCEPTION 'La descripción debe referenciar al mismo ticket' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_prompt_version, v_schema_version, v_sanitizer_version
  FROM public.customer_experience_processing_versions();

  -- Con contenido vacío/insuficiente o IA deshabilitada no se encola ni se
  -- llama a proveedores; la interacción queda registrada como skipped.
  v_status := CASE WHEN v_eligible AND v_ia_habilitada THEN 'pending' ELSE 'skipped' END;

  INSERT INTO public.customer_interactions (
    ticket_id, channel, source_type, source_id, source_message_id,
    speaker_role, author_user_id, occurred_at, content_hash,
    content_length, processing_status
  ) VALUES (
    p_ticket_id, p_channel, p_source_type, p_source_id, p_source_message_id,
    p_speaker_role, p_author_user_id, COALESCE(p_occurred_at, now()), v_hash,
    v_content_length, v_status
  )
  ON CONFLICT (source_type, source_id) DO UPDATE SET
    channel = EXCLUDED.channel,
    source_message_id = EXCLUDED.source_message_id,
    speaker_role = EXCLUDED.speaker_role,
    author_user_id = EXCLUDED.author_user_id,
    occurred_at = EXCLUDED.occurred_at,
    content_hash = EXCLUDED.content_hash,
    content_length = EXCLUDED.content_length,
    processing_status = CASE
      WHEN EXCLUDED.speaker_role NOT IN ('customer', 'agent') THEN 'skipped'
      WHEN EXCLUDED.content_length < 2 THEN 'skipped'
      WHEN public.customer_interactions.speaker_role = EXCLUDED.speaker_role
       AND public.customer_interactions.content_hash = EXCLUDED.content_hash
        THEN public.customer_interactions.processing_status
      ELSE EXCLUDED.processing_status
    END,
    last_error = CASE
      WHEN public.customer_interactions.content_hash = EXCLUDED.content_hash
       AND public.customer_interactions.speaker_role = EXCLUDED.speaker_role
        THEN public.customer_interactions.last_error
      ELSE NULL
    END,
    updated_at = now()
  RETURNING id INTO v_id;

  -- Un cambio de contenido invalida trabajos anteriores de esa interacción.
  UPDATE public.customer_interaction_jobs
  SET status = 'completed',
      completed_at = now(),
      last_error = 'Superado por edición de contenido',
      locked_at = NULL,
      locked_by = NULL,
      updated_at = now()
  WHERE interaction_id = v_id
    AND content_hash <> v_hash
    AND status IN ('pending', 'processing', 'error');

  IF NOT v_eligible THEN
    UPDATE public.customer_interaction_jobs
    SET status = 'completed',
        completed_at = now(),
        last_error = 'Interacción excluida del análisis',
        locked_at = NULL,
        locked_by = NULL,
        updated_at = now()
    WHERE interaction_id = v_id
      AND status IN ('pending', 'processing', 'error');
    RETURN v_id;
  END IF;

  SELECT ci.processing_status INTO v_current_status
  FROM public.customer_interactions ci WHERE ci.id = v_id;

  -- Un dead-letter (incluidas exclusiones de privacidad) no se reactiva de
  -- forma automática; requiere la RPC administrativa explícita.
  IF v_current_status IN ('dead_letter', 'processing') THEN
    RETURN v_id;
  END IF;

  IF NOT v_ia_habilitada THEN
    RETURN v_id;
  END IF;

  IF v_current_status IN ('pending', 'completed', 'error', 'skipped') THEN
    SELECT EXISTS (
      SELECT 1 FROM public.customer_sentiment_analyses sa
      WHERE sa.interaction_id = v_id
        AND sa.content_hash = v_hash
        AND sa.prompt_version = v_prompt_version
        AND sa.schema_version = v_schema_version
        AND sa.sanitizer_version = v_sanitizer_version
    ) INTO v_tiene_analisis_vigente;

    IF v_tiene_analisis_vigente THEN
      -- Análisis vigente para la versión actual: no se reanaliza ni se llama
      -- a IA de nuevo (idempotencia).
      UPDATE public.customer_interactions
      SET processing_status = 'completed', last_error = NULL, updated_at = now()
      WHERE id = v_id
        AND processing_status <> 'completed';

      -- Evita trabajos pendientes/error huérfanos cuando ya existe análisis
      -- vigente. No toca trabajos `processing` ni `dead_letter`.
      UPDATE public.customer_interaction_jobs
      SET status = 'completed',
          completed_at = now(),
          last_error = 'Análisis vigente ya disponible',
          locked_at = NULL,
          locked_by = NULL,
          updated_at = now()
      WHERE interaction_id = v_id
        AND content_hash = v_hash
        AND status IN ('pending', 'error');

      RETURN v_id;
    END IF;

    UPDATE public.customer_interactions
    SET processing_status = 'pending', updated_at = now()
    WHERE id = v_id
      AND processing_status <> 'pending';

    INSERT INTO public.customer_interaction_jobs (
      interaction_id, content_hash, prompt_version, schema_version, sanitizer_version
    ) VALUES (
      v_id, v_hash, v_prompt_version, v_schema_version, v_sanitizer_version
    )
    ON CONFLICT (interaction_id, content_hash) DO NOTHING;

    -- Reencola trabajos completados/error o pendientes de versión anterior.
    -- No toca dead_letter ni un trabajo en procesamiento.
    UPDATE public.customer_interaction_jobs
    SET prompt_version = v_prompt_version,
        schema_version = v_schema_version,
        sanitizer_version = v_sanitizer_version,
        status = 'pending',
        available_at = now(),
        attempts = 0,
        locked_at = NULL,
        locked_by = NULL,
        last_error = NULL,
        completed_at = NULL,
        updated_at = now()
    WHERE interaction_id = v_id
      AND content_hash = v_hash
      AND (
        status IN ('completed', 'error')
        OR (
          status = 'pending'
          AND (
            prompt_version IS DISTINCT FROM v_prompt_version
            OR schema_version IS DISTINCT FROM v_schema_version
            OR sanitizer_version IS DISTINCT FROM v_sanitizer_version
          )
        )
      );
  END IF;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_customer_interaction(
  uuid, text, uuid, text, text, text, uuid, timestamptz, text
) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Triggers de captura de descripción (mapeo a canales oficiales; H-01)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trg_tickets_interaccion_inicial()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_role text;
  v_channel text;
  v_message_id text;
BEGIN
  v_role := public.clasificar_descripcion_ticket(NEW);
  v_channel := CASE
    WHEN NEW.channel::text = 'email' THEN 'email'
    WHEN NEW.channel::text = 'phone' THEN 'phone'
    WHEN NEW.channel::text = 'manual'
      AND NEW.interaction_channel IN ('email', 'phone', 'manual', 'in_person', 'whatsapp')
      THEN NEW.interaction_channel
    WHEN NEW.channel::text = 'manual' THEN 'manual'
    WHEN NEW.channel::text IN ('in_person', 'whatsapp') THEN NEW.channel::text
    ELSE 'manual'
  END;
  v_message_id := COALESCE(
    public.extraer_email_id_comentario(NEW.description),
    NULLIF(NEW.source_ref, '')
  );

  PERFORM public.registrar_customer_interaction(
    NEW.id,
    'ticket_description',
    NEW.id,
    v_role,
    v_channel,
    v_message_id,
    NEW.created_by,
    COALESCE(NEW.created_at, now()),
    NEW.description
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_tickets_interaccion_inicial_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_role text;
  v_channel text;
  v_message_id text;
  v_actor_role text;
BEGIN
  -- Defensa en profundidad ante actores autenticados no staff (p. ej. un
  -- cliente del portal actualizando su ticket cerrado por la política RLS
  -- existente): no recapturar ni sobrescribir interacciones existentes.
  -- Contextos confiables (service_role/backfill/trigger interno) tienen
  -- auth.uid() NULL; el personal interno autenticado sí puede editar.
  IF auth.uid() IS NOT NULL THEN
    SELECT p.role::text INTO v_actor_role
    FROM public.profiles p
    WHERE p.id = auth.uid();
    IF v_actor_role IS NULL OR v_actor_role NOT IN ('admin', 'owner', 'tecnico') THEN
      RETURN NEW;
    END IF;
  END IF;

  v_role := public.clasificar_descripcion_ticket(NEW);
  v_channel := CASE
    WHEN NEW.channel::text = 'email' THEN 'email'
    WHEN NEW.channel::text = 'phone' THEN 'phone'
    WHEN NEW.channel::text = 'manual'
      AND NEW.interaction_channel IN ('email', 'phone', 'manual', 'in_person', 'whatsapp')
      THEN NEW.interaction_channel
    WHEN NEW.channel::text = 'manual' THEN 'manual'
    WHEN NEW.channel::text IN ('in_person', 'whatsapp') THEN NEW.channel::text
    ELSE 'manual'
  END;
  v_message_id := COALESCE(
    public.extraer_email_id_comentario(NEW.description),
    NULLIF(NEW.source_ref, '')
  );
  PERFORM public.registrar_customer_interaction(
    NEW.id,
    'ticket_description',
    NEW.id,
    v_role,
    v_channel,
    v_message_id,
    NEW.created_by,
    COALESCE(NEW.created_at, now()),
    NEW.description
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tickets_interaccion_inicial_ins ON public.tickets;
CREATE TRIGGER trg_tickets_interaccion_inicial_ins
AFTER INSERT ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.trg_tickets_interaccion_inicial();

DROP TRIGGER IF EXISTS trg_tickets_interaccion_inicial_upd ON public.tickets;
CREATE TRIGGER trg_tickets_interaccion_inicial_upd
AFTER UPDATE OF description, interaction_channel, interaction_role ON public.tickets
FOR EACH ROW
WHEN (
  OLD.description IS DISTINCT FROM NEW.description
  OR OLD.interaction_channel IS DISTINCT FROM NEW.interaction_channel
  OR OLD.interaction_role IS DISTINCT FROM NEW.interaction_role
)
EXECUTE FUNCTION public.trg_tickets_interaccion_inicial_update();

-- ----------------------------------------------------------------------------
-- 6. Backfill manual (definición actualizada; NO se ejecuta en esta migración)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.encolar_interacciones_historicas(
  p_limite integer DEFAULT 500,
  p_ultimos_dias integer DEFAULT 90
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limite, 500), 1), 2000);
  v_dias integer := GREATEST(COALESCE(p_ultimos_dias, 90), 1);
  v_ticket public.tickets%ROWTYPE;
  v_comment record;
  v_cls record;
  v_tickets integer := 0;
  v_comments integer := 0;
  v_prompt_version text;
  v_schema_version text;
  v_sanitizer_version text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado: se requiere rol admin u owner' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_prompt_version, v_schema_version, v_sanitizer_version
  FROM public.customer_experience_processing_versions();

  FOR v_comment IN
    SELECT tc.id, tc.ticket_id, tc.user_id, tc.comment, tc.is_internal, tc.created_at
    FROM public.ticket_comments tc
    WHERE tc.created_at >= now() - make_interval(days => v_dias)
      AND (
        NOT EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_comment' AND ci.source_id = tc.id
        )
        OR EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_comment' AND ci.source_id = tc.id
            AND ci.speaker_role IN ('customer', 'agent')
            AND ci.processing_status <> 'dead_letter'
            AND NOT EXISTS (
              SELECT 1 FROM public.customer_sentiment_analyses sa
              WHERE sa.interaction_id = ci.id
                AND sa.content_hash = ci.content_hash
                AND sa.prompt_version = v_prompt_version
                AND sa.schema_version = v_schema_version
                AND sa.sanitizer_version = v_sanitizer_version
            )
        )
      )
    ORDER BY tc.created_at DESC
    LIMIT v_limit
  LOOP
    SELECT * INTO v_cls
    FROM public.clasificar_comentario_interaccion(
      v_comment.ticket_id, v_comment.user_id, v_comment.is_internal, v_comment.comment
    );
    PERFORM public.registrar_customer_interaction(
      v_comment.ticket_id, 'ticket_comment', v_comment.id,
      v_cls.speaker_role, v_cls.channel, v_cls.source_message_id,
      v_comment.user_id, v_comment.created_at, v_comment.comment
    );
    v_comments := v_comments + 1;
  END LOOP;

  FOR v_ticket IN
    SELECT t.*
    FROM public.tickets t
    WHERE t.created_at >= now() - make_interval(days => v_dias)
      AND (
        NOT EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_description' AND ci.source_id = t.id
        )
        OR EXISTS (
          SELECT 1 FROM public.customer_interactions ci
          WHERE ci.source_type = 'ticket_description' AND ci.source_id = t.id
            AND ci.speaker_role IN ('customer', 'agent')
            AND ci.processing_status <> 'dead_letter'
            AND NOT EXISTS (
              SELECT 1 FROM public.customer_sentiment_analyses sa
              WHERE sa.interaction_id = ci.id
                AND sa.content_hash = ci.content_hash
                AND sa.prompt_version = v_prompt_version
                AND sa.schema_version = v_schema_version
                AND sa.sanitizer_version = v_sanitizer_version
            )
        )
      )
    ORDER BY t.created_at DESC
    LIMIT v_limit
  LOOP
    PERFORM public.registrar_customer_interaction(
      v_ticket.id, 'ticket_description', v_ticket.id,
      public.clasificar_descripcion_ticket(v_ticket),
      CASE
        WHEN v_ticket.channel::text = 'email' THEN 'email'
        WHEN v_ticket.channel::text = 'phone' THEN 'phone'
        WHEN v_ticket.channel::text = 'manual'
          AND v_ticket.interaction_channel IN ('email', 'phone', 'manual', 'in_person', 'whatsapp')
          THEN v_ticket.interaction_channel
        WHEN v_ticket.channel::text = 'manual' THEN 'manual'
        WHEN v_ticket.channel::text IN ('in_person', 'whatsapp') THEN v_ticket.channel::text
        ELSE 'manual'
      END,
      COALESCE(public.extraer_email_id_comentario(v_ticket.description), NULLIF(v_ticket.source_ref, '')),
      v_ticket.created_by,
      COALESCE(v_ticket.created_at, now()),
      v_ticket.description
    );
    v_tickets := v_tickets + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'tickets_encolados', v_tickets,
    'comentarios_encolados', v_comments,
    'versions', jsonb_build_object(
      'prompt_version', v_prompt_version,
      'schema_version', v_schema_version,
      'sanitizer_version', v_sanitizer_version
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.encolar_interacciones_historicas(integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.encolar_interacciones_historicas(integer, integer)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

-- Fin de la migración local (no ejecutada en producción).

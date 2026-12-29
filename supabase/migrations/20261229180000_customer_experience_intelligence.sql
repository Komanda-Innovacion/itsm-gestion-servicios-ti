-- ============================================================================
-- Komanda Intelligence Dashboard — Customer Experience & Communication
-- Intelligence (base de datos, cola durable, RLS y métricas deterministas)
-- ============================================================================
--
-- Contexto del repositorio auditado:
--   * El ITSM es de una sola organización (no existe tabla organizations ni
--     organization_id). El aislamiento real se da entre el personal de soporte
--     y los clientes del Portal mediante `public.portal_is_support_staff()` y
--     `public.portal_can_view_ticket(uuid)`.
--   * Los análisis de experiencia son información interna de Komanda: solo el
--     personal de soporte (admin, owner, tecnico, auditor) puede consultarlos.
--     Los clientes del portal no ven análisis, alertas ni evidencia.
--   * El contenido original NO se duplica. `customer_interactions` guarda una
--     referencia (source_type + source_id), el hash del contenido normalizado y
--     metadatos mínimos. La Edge Function lee el contenido autorizado desde
--     `tickets.description` / `ticket_comments.comment` con service_role.
--
-- Este archivo:
--   1. Configuración de proveedor IA por tarea en `knowledge_config`
--      (nomenclatura existente `ia_<ambito>_*`, ámbito `experiencia`).
--   2. Tablas: customer_interactions, customer_sentiment_analyses,
--      customer_experience_alerts, customer_experience_alert_events,
--      customer_interaction_jobs.
--   3. Clasificación confiable de participantes + triggers de encolado
--      desacoplados del camino crítico de correo/comentarios.
--   4. Cola durable con claim atómico (SKIP LOCKED), reintentos con backoff,
--      dead-letter y recuperación de trabajos bloqueados.
--   5. RPCs de métricas deterministas (cobertura, denominadores explícitos).
--   6. RLS, privilegios mínimos, auditoría de alertas y cron opcional.
--
-- No modifica tablas operativas existentes ni cambia la clasificación/SLA.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Configuración de IA para experiencia (reutiliza adaptador compartido)
-- ----------------------------------------------------------------------------
INSERT INTO public.knowledge_config (clave, valor, tipo, descripcion) VALUES
  ('ia_experiencia_habilitado', 'false', 'booleano', 'Activa el análisis asíncrono de experiencia del cliente (false por defecto; requiere activación administrativa explícita)'),
  ('ia_experiencia_proveedor', '', 'texto', 'Proveedor IA para experiencia (openai, anthropic u openrouter; vacío = heredar del asistente)'),
  ('ia_experiencia_modelo_openai', '', 'texto', 'Modelo de OpenAI para experiencia (vacío = heredar del asistente)'),
  ('ia_experiencia_modelo_anthropic', '', 'texto', 'Modelo de Anthropic para experiencia (vacío = heredar del asistente)'),
  ('ia_experiencia_modelo_openrouter', '', 'texto', 'Modelo de OpenRouter para experiencia (vacío = heredar del asistente)'),
  ('ia_experiencia_temperatura', '0.1', 'numero', 'Temperatura del análisis de experiencia (0-2)'),
  ('ia_experiencia_max_tokens', '1200', 'numero', 'Máximo de tokens por análisis de experiencia'),
  ('ia_experiencia_timeout_ms', '30000', 'numero', 'Timeout en milisegundos por llamada de experiencia'),
  ('ia_experiencia_fallback_proveedor', '', 'texto', 'Proveedor IA de respaldo para experiencia (vacío = sin fallback)'),
  ('ia_experiencia_fallback_modelo_openai', '', 'texto', 'Modelo de respaldo en OpenAI para experiencia'),
  ('ia_experiencia_fallback_modelo_anthropic', '', 'texto', 'Modelo de respaldo en Anthropic para experiencia'),
  ('ia_experiencia_fallback_modelo_openrouter', '', 'texto', 'Modelo de respaldo en OpenRouter para experiencia')
ON CONFLICT (clave) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 1. Tablas
-- ----------------------------------------------------------------------------

-- 1.1 Interacciones normalizadas (sin duplicar el contenido original)
CREATE TABLE IF NOT EXISTS public.customer_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email', 'ticket_comment', 'phone')),
  source_type text NOT NULL CHECK (source_type IN ('ticket_description', 'ticket_comment', 'phone_call')),
  source_id uuid NOT NULL,
  source_message_id text,
  speaker_role text NOT NULL CHECK (speaker_role IN ('customer', 'agent', 'system', 'internal', 'unknown')),
  author_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  occurred_at timestamptz NOT NULL,
  content_hash text NOT NULL,
  content_length integer NOT NULL DEFAULT 0 CHECK (content_length >= 0),
  processing_status text NOT NULL DEFAULT 'pending'
    CHECK (processing_status IN ('pending', 'processing', 'completed', 'skipped', 'error', 'dead_letter')),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_interactions_source_unique UNIQUE (source_type, source_id)
);

CREATE INDEX IF NOT EXISTS idx_customer_interactions_ticket_occurred
  ON public.customer_interactions (ticket_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_interactions_speaker_status
  ON public.customer_interactions (speaker_role, processing_status);
CREATE INDEX IF NOT EXISTS idx_customer_interactions_occurred
  ON public.customer_interactions (occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_interactions_author
  ON public.customer_interactions (author_user_id);

-- 1.2 Resultados versionados del análisis de IA
CREATE TABLE IF NOT EXISTS public.customer_sentiment_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_id uuid NOT NULL REFERENCES public.customer_interactions(id) ON DELETE CASCADE,
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  speaker_role text NOT NULL CHECK (speaker_role IN ('customer', 'agent')),
  sentiment text NOT NULL CHECK (sentiment IN ('positive', 'neutral', 'negative', 'mixed', 'undetermined')),
  sentiment_score numeric(5,2) CHECK (sentiment_score BETWEEN 0 AND 100),
  frustration_level text CHECK (frustration_level IN ('low', 'medium', 'high', 'critical', 'unknown')),
  urgency_level text CHECK (urgency_level IN ('low', 'medium', 'high', 'critical', 'unknown')),
  experience_risk text NOT NULL DEFAULT 'unknown'
    CHECK (experience_risk IN ('low', 'medium', 'high', 'critical', 'unknown')),
  intent text,
  customer_effort text CHECK (customer_effort IN ('low', 'medium', 'high', 'critical', 'unknown')),
  clarity_score numeric(5,2) CHECK (clarity_score BETWEEN 0 AND 100),
  empathy_score numeric(5,2) CHECK (empathy_score BETWEEN 0 AND 100),
  professionalism_score numeric(5,2) CHECK (professionalism_score BETWEEN 0 AND 100),
  resolution_orientation_score numeric(5,2) CHECK (resolution_orientation_score BETWEEN 0 AND 100),
  next_steps_clarity_score numeric(5,2) CHECK (next_steps_clarity_score BETWEEN 0 AND 100),
  follow_up_commitment boolean,
  solution_perception text
    CHECK (solution_perception IN ('confirmed', 'partial', 'not_confirmed', 'insufficient_evidence')),
  topics text[] NOT NULL DEFAULT '{}'::text[],
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence) = 'array'),
  recommendation text,
  confidence numeric(4,3) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
  insufficient_evidence boolean NOT NULL DEFAULT false,
  provider text NOT NULL,
  model text NOT NULL,
  prompt_version text NOT NULL,
  schema_version text NOT NULL,
  content_hash text NOT NULL,
  tokens_prompt integer,
  tokens_completion integer,
  tokens_total integer,
  latency_ms integer,
  analyzed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Un análisis vigente por interacción + hash + versión de prompt/esquema.
  -- Reintentos del mismo trabajo hacen UPSERT; un cambio de versión conserva
  -- histórico porque cambia la clave única.
  CONSTRAINT customer_sentiment_analyses_version_unique
    UNIQUE (interaction_id, content_hash, prompt_version, schema_version),
  -- Atributos de agente solo aplican a respuestas de agente.
  CONSTRAINT customer_sentiment_analyses_agent_fields CHECK (
    speaker_role = 'agent' OR (
      clarity_score IS NULL AND empathy_score IS NULL AND professionalism_score IS NULL
      AND resolution_orientation_score IS NULL AND next_steps_clarity_score IS NULL
      AND follow_up_commitment IS NULL
    )
  ),
  -- Atributos de cliente solo aplican a mensajes de cliente.
  CONSTRAINT customer_sentiment_analyses_customer_fields CHECK (
    speaker_role = 'customer' OR (
      customer_effort IS NULL AND frustration_level IS NULL AND solution_perception IS NULL
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_csa_ticket_occurred
  ON public.customer_sentiment_analyses (ticket_id, analyzed_at DESC);
CREATE INDEX IF NOT EXISTS idx_csa_interaction
  ON public.customer_sentiment_analyses (interaction_id);
CREATE INDEX IF NOT EXISTS idx_csa_speaker_sentiment
  ON public.customer_sentiment_analyses (speaker_role, sentiment);
CREATE INDEX IF NOT EXISTS idx_csa_topics_gin
  ON public.customer_sentiment_analyses USING gin (topics);

-- 1.3 Cola durable (outbox) de procesamiento asíncrono
CREATE TABLE IF NOT EXISTS public.customer_interaction_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_id uuid NOT NULL REFERENCES public.customer_interactions(id) ON DELETE CASCADE,
  content_hash text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'error', 'dead_letter')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 4 CHECK (max_attempts > 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_interaction_jobs_interaction_hash_unique UNIQUE (interaction_id, content_hash)
);

CREATE INDEX IF NOT EXISTS idx_cij_pending
  ON public.customer_interaction_jobs (status, available_at)
  WHERE status IN ('pending', 'processing');
CREATE INDEX IF NOT EXISTS idx_cij_interaction
  ON public.customer_interaction_jobs (interaction_id);

-- 1.4 Alertas de experiencia (revisión humana, nunca acción automática)
CREATE TABLE IF NOT EXISTS public.customer_experience_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  interaction_id uuid REFERENCES public.customer_interactions(id) ON DELETE SET NULL,
  analysis_id uuid REFERENCES public.customer_sentiment_analyses(id) ON DELETE SET NULL,
  alert_type text NOT NULL CHECK (alert_type IN (
    'high_frustration', 'negative_sentiment', 'experience_deterioration',
    'communication_gap', 'unanswered_customer', 'closed_without_confirmation',
    'recurring_dissatisfaction', 'experience_risk'
  )),
  severity text NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  title text NOT NULL,
  description text NOT NULL,
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence) = 'array'),
  recommendation text,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'acknowledged', 'in_progress', 'resolved', 'dismissed')),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  acknowledged_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  dedupe_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customer_experience_alerts_dedupe_unique UNIQUE (dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_cea_status_severity
  ON public.customer_experience_alerts (status, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cea_ticket
  ON public.customer_experience_alerts (ticket_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cea_assigned
  ON public.customer_experience_alerts (assigned_to);

-- 1.5 Bitácora de cambios de alertas (auditoría funcional)
CREATE TABLE IF NOT EXISTS public.customer_experience_alert_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_id uuid NOT NULL REFERENCES public.customer_experience_alerts(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('created', 'status_changed', 'assigned', 'updated')),
  from_status text,
  to_status text,
  note text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ceae_alert_created
  ON public.customer_experience_alert_events (alert_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Helpers de normalización, clasificación y registro de interacciones
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.normalizar_texto_interaccion(p_text text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT btrim(regexp_replace(COALESCE(p_text, ''), '\s+', ' ', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.hash_contenido_interaccion(p_text text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT encode(sha256(convert_to(public.normalizar_texto_interaccion(p_text), 'UTF8')), 'hex');
$$;

CREATE OR REPLACE FUNCTION public.extraer_email_correo_entrante(p_text text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT NULLIF(
    lower(substring(lower(COALESCE(p_text, '')) from 'respuesta por correo de:\*\*\s*<?([^>\s]+@[^>\s]+)')),
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.extraer_email_id_comentario(p_text text)
RETURNS text
LANGUAGE sql IMMUTABLE
AS $$
  SELECT NULLIF(btrim(substring(COALESCE(p_text, '') from 'email_id:([^\s]+)')), '');
$$;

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
      RETURN QUERY SELECT 'system'::text, 'ticket_comment'::text, v_message_id;
    ELSE
      RETURN QUERY SELECT 'internal'::text, 'ticket_comment'::text, v_message_id;
    END IF;
    RETURN;
  END IF;

  IF p_user_id IS NOT NULL THEN
    SELECT p.role::text INTO v_rol FROM public.profiles p WHERE p.id = p_user_id;
    IF v_rol IN ('admin', 'owner', 'tecnico') THEN
      RETURN QUERY SELECT 'agent'::text, 'ticket_comment'::text, v_message_id;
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
        RETURN QUERY SELECT 'customer'::text, 'ticket_comment'::text, v_message_id;
      ELSE
        RETURN QUERY SELECT 'unknown'::text, 'ticket_comment'::text, v_message_id;
      END IF;
    ELSE
      -- Auditor (solo lectura) o cualquier rol inesperado: no es voz del
      -- cliente ni respuesta operativa de agente; se excluye del análisis.
      RETURN QUERY SELECT 'unknown'::text, 'ticket_comment'::text, v_message_id;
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
    RETURN QUERY SELECT 'system'::text, 'ticket_comment'::text, v_message_id;
    RETURN;
  END IF;

  RETURN QUERY SELECT 'unknown'::text, 'ticket_comment'::text, v_message_id;
END;
$$;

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

  -- Ticket creado por un usuario: staff = borrador/no es voz auténtica del
  -- cliente. `read_only` solo es cliente si su identidad coincide con el
  -- cliente del ticket o con su remitente; un read_only interno no se cuenta.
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
    -- Staff (incluido auditor), read_only interno o rol desconocido.
    RETURN 'unknown';
  END IF;

  RETURN 'unknown';
END;
$$;

-- Registra/actualiza una interacción y encola un trabajo solo si el rol es
-- analizable (customer/agent). system/internal/unknown quedan como `skipped`
-- y nunca consumen IA ni entran en indicadores de sentimiento.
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
  v_status text;
  v_eligible boolean := p_speaker_role IN ('customer', 'agent');
  v_ia_habilitada boolean := EXISTS (
    SELECT 1 FROM public.knowledge_config kc
    WHERE kc.clave = 'ia_experiencia_habilitado'
      AND lower(btrim(COALESCE(kc.valor, ''))) = 'true'
  );
  v_id uuid;
  v_current_status text;
BEGIN
  -- Función interna (solo triggers/definer). Aun así valida parámetros
  -- antes de escribir; el EXECUTE está revocado de PUBLIC/anon/authenticated.
  IF p_ticket_id IS NULL OR p_source_id IS NULL THEN
    RAISE EXCEPTION 'Interacción de experiencia sin ticket o fuente' USING ERRCODE = '22023';
  END IF;
  IF p_source_type NOT IN ('ticket_description', 'ticket_comment', 'phone_call') THEN
    RAISE EXCEPTION 'source_type inválido: %', p_source_type USING ERRCODE = '22023';
  END IF;
  IF p_channel NOT IN ('email', 'ticket_comment', 'phone') THEN
    RAISE EXCEPTION 'channel inválido: %', p_channel USING ERRCODE = '22023';
  END IF;
  IF p_speaker_role NOT IN ('customer', 'agent', 'system', 'internal', 'unknown') THEN
    RAISE EXCEPTION 'speaker_role inválido: %', p_speaker_role USING ERRCODE = '22023';
  END IF;
  IF p_source_type = 'ticket_description' AND p_source_id <> p_ticket_id THEN
    RAISE EXCEPTION 'La descripción debe referenciar al mismo ticket' USING ERRCODE = '22023';
  END IF;

  -- Con IA deshabilitada no se encola ni se llama a proveedores; la
  -- interacción queda registrada como skipped para no acumular backlog.
  v_status := CASE WHEN v_eligible AND v_ia_habilitada THEN 'pending' ELSE 'skipped' END;

  INSERT INTO public.customer_interactions (
    ticket_id, channel, source_type, source_id, source_message_id,
    speaker_role, author_user_id, occurred_at, content_hash,
    content_length, processing_status
  ) VALUES (
    p_ticket_id, p_channel, p_source_type, p_source_id, p_source_message_id,
    p_speaker_role, p_author_user_id, COALESCE(p_occurred_at, now()), v_hash,
    char_length(public.normalizar_texto_interaccion(p_content)), v_status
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

  IF v_current_status = 'pending' THEN
    -- Si ya existe un análisis válido para este contenido (p. ej. se editó y
    -- volvió al texto original), no se reanaliza ni se llama a IA de nuevo.
    IF EXISTS (
      SELECT 1 FROM public.customer_sentiment_analyses sa
      WHERE sa.interaction_id = v_id AND sa.content_hash = v_hash
    ) THEN
      UPDATE public.customer_interactions
      SET processing_status = 'completed', last_error = NULL, updated_at = now()
      WHERE id = v_id;
    ELSE
      INSERT INTO public.customer_interaction_jobs (interaction_id, content_hash)
      VALUES (v_id, v_hash)
      ON CONFLICT (interaction_id, content_hash) DO UPDATE SET
        status = 'pending',
        available_at = now(),
        attempts = 0,
        locked_at = NULL,
        locked_by = NULL,
        last_error = NULL,
        completed_at = NULL,
        updated_at = now()
      WHERE public.customer_interaction_jobs.status IN ('completed', 'dead_letter', 'error');
    END IF;
  END IF;

  RETURN v_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Triggers de captura (desacoplados del camino crítico)
-- ----------------------------------------------------------------------------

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
  FROM public.clasificar_comentario_interaccion(
    NEW.ticket_id, NEW.user_id, NEW.is_internal, NEW.comment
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
  FROM public.clasificar_comentario_interaccion(
    NEW.ticket_id, NEW.user_id, NEW.is_internal, NEW.comment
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

CREATE OR REPLACE FUNCTION public.trg_ticket_comments_interaccion_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  DELETE FROM public.customer_interactions
  WHERE source_type = 'ticket_comment' AND source_id = OLD.id;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_ticket_comments_interaccion_ins ON public.ticket_comments;
CREATE TRIGGER trg_ticket_comments_interaccion_ins
AFTER INSERT ON public.ticket_comments
FOR EACH ROW EXECUTE FUNCTION public.trg_ticket_comments_interaccion();

DROP TRIGGER IF EXISTS trg_ticket_comments_interaccion_upd ON public.ticket_comments;
CREATE TRIGGER trg_ticket_comments_interaccion_upd
AFTER UPDATE OF comment, is_internal ON public.ticket_comments
FOR EACH ROW
WHEN (OLD.comment IS DISTINCT FROM NEW.comment OR OLD.is_internal IS DISTINCT FROM NEW.is_internal)
EXECUTE FUNCTION public.trg_ticket_comments_interaccion_update();

DROP TRIGGER IF EXISTS trg_ticket_comments_interaccion_del ON public.ticket_comments;
CREATE TRIGGER trg_ticket_comments_interaccion_del
AFTER DELETE ON public.ticket_comments
FOR EACH ROW EXECUTE FUNCTION public.trg_ticket_comments_interaccion_delete();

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
    ELSE 'ticket_comment'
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
BEGIN
  v_role := public.clasificar_descripcion_ticket(NEW);
  v_channel := CASE
    WHEN NEW.channel::text = 'email' THEN 'email'
    WHEN NEW.channel::text = 'phone' THEN 'phone'
    ELSE 'ticket_comment'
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
AFTER UPDATE OF description ON public.tickets
FOR EACH ROW
WHEN (OLD.description IS DISTINCT FROM NEW.description)
EXECUTE FUNCTION public.trg_tickets_interaccion_inicial_update();

-- ----------------------------------------------------------------------------
-- 4. Funciones de la cola durable
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reclamar_customer_interaction_job(p_worker_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_job public.customer_interaction_jobs%ROWTYPE;
BEGIN
  -- Recupera trabajos colgados (instancia caída/timeout) y los devuelve a
  -- la cola o a dead-letter si ya agotaron intentos. También devuelve la
  -- interacción a `pending` para que pueda volver a reclamarse. La ventana
  -- de 15 minutos cubre el peor caso de un trabajo individual (dos
  -- proveedores con timeout máximo de 120 s cada uno) sin solaparse con el cron.
  WITH expirados AS (
    UPDATE public.customer_interaction_jobs
    SET status = CASE WHEN attempts >= max_attempts THEN 'dead_letter' ELSE 'pending' END,
        available_at = CASE WHEN attempts >= max_attempts THEN available_at ELSE now() END,
        locked_at = NULL,
        locked_by = NULL,
        last_error = left(COALESCE(last_error, '') || ' [bloqueo expirado]', 500),
        updated_at = now()
    WHERE status = 'processing'
      AND locked_at < now() - interval '15 minutes'
    RETURNING interaction_id, status
  )
  UPDATE public.customer_interactions ci
  SET processing_status = CASE WHEN ex.status = 'dead_letter' THEN 'dead_letter' ELSE 'pending' END,
      updated_at = now()
  FROM expirados ex
  WHERE ci.id = ex.interaction_id;

  WITH candidate AS (
    SELECT j.id
    FROM public.customer_interaction_jobs j
    JOIN public.customer_interactions i ON i.id = j.interaction_id
    WHERE j.status = 'pending'
      AND j.available_at <= now()
      AND j.content_hash = i.content_hash
      AND i.processing_status IN ('pending', 'error')
    ORDER BY j.available_at, j.created_at
    FOR UPDATE OF j SKIP LOCKED
    LIMIT 1
  )
  UPDATE public.customer_interaction_jobs j
  SET status = 'processing',
      attempts = j.attempts + 1,
      locked_at = now(),
      locked_by = left(COALESCE(NULLIF(btrim(p_worker_id), ''), 'worker'), 100),
      updated_at = now()
  FROM candidate c
  WHERE j.id = c.id
  RETURNING j.* INTO v_job;

  IF v_job.id IS NULL THEN
    RETURN NULL;
  END IF;

  UPDATE public.customer_interactions
  SET processing_status = 'processing',
      updated_at = now()
  WHERE id = v_job.interaction_id
    AND content_hash = v_job.content_hash;

  RETURN jsonb_build_object(
    'job_id', v_job.id,
    'interaction_id', v_job.interaction_id,
    'content_hash', v_job.content_hash,
    'attempts', v_job.attempts,
    'max_attempts', v_job.max_attempts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reclamar_customer_interaction_job(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reclamar_customer_interaction_job(text) TO service_role;

CREATE OR REPLACE FUNCTION public.liberar_customer_interaction_job(p_job_id uuid, p_delay_seconds integer DEFAULT 300)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_interaction_id uuid;
BEGIN
  UPDATE public.customer_interaction_jobs
  SET status = 'pending',
      attempts = GREATEST(attempts - 1, 0),
      available_at = now() + make_interval(secs => GREATEST(COALESCE(p_delay_seconds, 300), 10)),
      locked_at = NULL,
      locked_by = NULL,
      updated_at = now()
  WHERE id = p_job_id
  RETURNING interaction_id INTO v_interaction_id;

  IF v_interaction_id IS NOT NULL THEN
    UPDATE public.customer_interactions
    SET processing_status = CASE
          WHEN processing_status = 'processing' THEN 'pending'
          ELSE processing_status
        END,
        updated_at = now()
    WHERE id = v_interaction_id;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.liberar_customer_interaction_job(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.liberar_customer_interaction_job(uuid, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.fallar_customer_interaction_job(
  p_job_id uuid,
  p_error text,
  p_terminal boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_job public.customer_interaction_jobs%ROWTYPE;
  v_terminal boolean;
  v_backoff integer;
  v_error text := left(COALESCE(NULLIF(btrim(p_error), ''), 'Error desconocido'), 500);
BEGIN
  SELECT * INTO v_job
  FROM public.customer_interaction_jobs
  WHERE id = p_job_id
  FOR UPDATE;

  IF v_job.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'Trabajo no encontrado');
  END IF;

  v_terminal := COALESCE(p_terminal, false) OR v_job.attempts >= v_job.max_attempts;
  v_backoff := LEAST(3600, GREATEST(30, v_job.attempts * v_job.attempts * 30));

  UPDATE public.customer_interaction_jobs
  SET status = CASE WHEN v_terminal THEN 'dead_letter' ELSE 'pending' END,
      available_at = CASE WHEN v_terminal THEN available_at ELSE now() + make_interval(secs => v_backoff) END,
      locked_at = NULL,
      locked_by = NULL,
      last_error = v_error,
      completed_at = CASE WHEN v_terminal THEN now() ELSE NULL END,
      updated_at = now()
  WHERE id = p_job_id;

  UPDATE public.customer_interactions
  SET processing_status = CASE WHEN v_terminal THEN 'dead_letter' ELSE 'pending' END,
      last_error = v_error,
      updated_at = now()
  WHERE id = v_job.interaction_id;

  RETURN jsonb_build_object(
    'ok', true,
    'terminal', v_terminal,
    'reintento_en_segundos', CASE WHEN v_terminal THEN NULL ELSE v_backoff END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.fallar_customer_interaction_job(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fallar_customer_interaction_job(uuid, text, boolean) TO service_role;

-- Guarda análisis + alertas + cierre del trabajo en una sola transacción.
-- La Edge Function valida previamente con Zod + reglas semánticas; la BD
-- vuelve a imponer rangos, coherencia de rol y unicidad de dedupe.
CREATE OR REPLACE FUNCTION public.completar_customer_interaction_job(
  p_job_id uuid,
  p_analysis jsonb,
  p_alerts jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_job public.customer_interaction_jobs%ROWTYPE;
  v_interaction public.customer_interactions%ROWTYPE;
  v_analysis_id uuid;
  v_alert jsonb;
  v_inserted_alerts integer := 0;
  v_alert_id uuid;
  v_severity text;
  v_dedupe text;
BEGIN
  SELECT * INTO v_job
  FROM public.customer_interaction_jobs
  WHERE id = p_job_id
  FOR UPDATE;

  IF v_job.id IS NULL THEN
    RAISE EXCEPTION 'Trabajo de experiencia no encontrado' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_interaction
  FROM public.customer_interactions
  WHERE id = v_job.interaction_id
  FOR UPDATE;

  IF v_interaction.id IS NULL THEN
    RAISE EXCEPTION 'Interacción no encontrada' USING ERRCODE = 'P0002';
  END IF;

  IF v_job.content_hash <> v_interaction.content_hash THEN
    UPDATE public.customer_interaction_jobs
    SET status = 'completed', completed_at = now(), locked_at = NULL, locked_by = NULL,
        last_error = 'Trabajo obsoleto por cambio de contenido', updated_at = now()
    WHERE id = p_job_id;
    RETURN jsonb_build_object('ok', false, 'obsoleto', true);
  END IF;

  IF v_interaction.speaker_role NOT IN ('customer', 'agent') THEN
    RAISE EXCEPTION 'La interacción no es analizable (rol %)', v_interaction.speaker_role
      USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.customer_sentiment_analyses (
    interaction_id, ticket_id, speaker_role, sentiment, sentiment_score,
    frustration_level, urgency_level, experience_risk, intent, customer_effort,
    clarity_score, empathy_score, professionalism_score, resolution_orientation_score,
    next_steps_clarity_score, follow_up_commitment, solution_perception,
    topics, evidence, recommendation, confidence, insufficient_evidence,
    provider, model, prompt_version, schema_version, content_hash,
    tokens_prompt, tokens_completion, tokens_total, latency_ms, analyzed_at
  ) VALUES (
    v_interaction.id,
    v_interaction.ticket_id,
    v_interaction.speaker_role,
    COALESCE(p_analysis->>'sentiment', 'undetermined'),
    NULLIF(p_analysis->>'sentiment_score', '')::numeric,
    NULLIF(p_analysis->>'frustration_level', ''),
    NULLIF(p_analysis->>'urgency_level', ''),
    COALESCE(NULLIF(p_analysis->>'experience_risk', ''), 'unknown'),
    NULLIF(btrim(p_analysis->>'intent'), ''),
    NULLIF(p_analysis->>'customer_effort', ''),
    NULLIF(p_analysis->>'clarity_score', '')::numeric,
    NULLIF(p_analysis->>'empathy_score', '')::numeric,
    NULLIF(p_analysis->>'professionalism_score', '')::numeric,
    NULLIF(p_analysis->>'resolution_orientation_score', '')::numeric,
    NULLIF(p_analysis->>'next_steps_clarity_score', '')::numeric,
    CASE WHEN p_analysis ? 'follow_up_commitment' AND jsonb_typeof(p_analysis->'follow_up_commitment') = 'boolean'
         THEN (p_analysis->>'follow_up_commitment')::boolean ELSE NULL END,
    NULLIF(p_analysis->>'solution_perception', ''),
    COALESCE(
      ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_analysis->'topics', '[]'::jsonb))),
      '{}'::text[]
    ),
    COALESCE(p_analysis->'evidence', '[]'::jsonb),
    NULLIF(btrim(p_analysis->>'recommendation'), ''),
    COALESCE(NULLIF(p_analysis->>'confidence', '')::numeric, 0),
    COALESCE((p_analysis->>'insufficient_evidence')::boolean, false),
    COALESCE(NULLIF(p_analysis->>'provider', ''), 'desconocido'),
    COALESCE(NULLIF(p_analysis->>'model', ''), 'desconocido'),
    COALESCE(NULLIF(p_analysis->>'prompt_version', ''), '1.0'),
    COALESCE(NULLIF(p_analysis->>'schema_version', ''), '1.0'),
    v_interaction.content_hash,
    NULLIF(p_analysis->>'tokens_prompt', '')::integer,
    NULLIF(p_analysis->>'tokens_completion', '')::integer,
    NULLIF(p_analysis->>'tokens_total', '')::integer,
    NULLIF(p_analysis->>'latency_ms', '')::integer,
    now()
  )
  ON CONFLICT (interaction_id, content_hash, prompt_version, schema_version)
  DO UPDATE SET
    speaker_role = EXCLUDED.speaker_role,
    sentiment = EXCLUDED.sentiment,
    sentiment_score = EXCLUDED.sentiment_score,
    frustration_level = EXCLUDED.frustration_level,
    urgency_level = EXCLUDED.urgency_level,
    experience_risk = EXCLUDED.experience_risk,
    intent = EXCLUDED.intent,
    customer_effort = EXCLUDED.customer_effort,
    clarity_score = EXCLUDED.clarity_score,
    empathy_score = EXCLUDED.empathy_score,
    professionalism_score = EXCLUDED.professionalism_score,
    resolution_orientation_score = EXCLUDED.resolution_orientation_score,
    next_steps_clarity_score = EXCLUDED.next_steps_clarity_score,
    follow_up_commitment = EXCLUDED.follow_up_commitment,
    solution_perception = EXCLUDED.solution_perception,
    topics = EXCLUDED.topics,
    evidence = EXCLUDED.evidence,
    recommendation = EXCLUDED.recommendation,
    confidence = EXCLUDED.confidence,
    insufficient_evidence = EXCLUDED.insufficient_evidence,
    provider = EXCLUDED.provider,
    model = EXCLUDED.model,
    tokens_prompt = EXCLUDED.tokens_prompt,
    tokens_completion = EXCLUDED.tokens_completion,
    tokens_total = EXCLUDED.tokens_total,
    latency_ms = EXCLUDED.latency_ms,
    analyzed_at = now(),
    updated_at = now()
  RETURNING id INTO v_analysis_id;

  FOR v_alert IN SELECT * FROM jsonb_array_elements(COALESCE(p_alerts, '[]'::jsonb))
  LOOP
    v_severity := COALESCE(v_alert->>'severity', 'medium');
    v_dedupe := COALESCE(
      NULLIF(v_alert->>'dedupe_key', ''),
      'interaction:' || v_interaction.id::text || ':' || COALESCE(v_alert->>'alert_type', 'experience_risk')
    );
    INSERT INTO public.customer_experience_alerts (
      ticket_id, interaction_id, analysis_id, alert_type, severity, title,
      description, evidence, recommendation, dedupe_key
    ) VALUES (
      v_interaction.ticket_id,
      v_interaction.id,
      v_analysis_id,
      COALESCE(NULLIF(v_alert->>'alert_type', ''), 'experience_risk'),
      v_severity,
      COALESCE(NULLIF(v_alert->>'title', ''), 'Alerta de experiencia'),
      COALESCE(NULLIF(v_alert->>'description', ''), 'Revisar la interacción analizada.'),
      COALESCE(v_alert->'evidence', p_analysis->'evidence', '[]'::jsonb),
      NULLIF(btrim(v_alert->>'recommendation'), ''),
      v_dedupe
    )
    ON CONFLICT (dedupe_key) DO NOTHING
    RETURNING id INTO v_alert_id;
    IF v_alert_id IS NOT NULL THEN
      v_inserted_alerts := v_inserted_alerts + 1;
    END IF;
  END LOOP;

  UPDATE public.customer_interactions
  SET processing_status = 'completed',
      last_error = NULL,
      updated_at = now()
  WHERE id = v_interaction.id;

  UPDATE public.customer_interaction_jobs
  SET status = 'completed',
      completed_at = now(),
      locked_at = NULL,
      locked_by = NULL,
      last_error = NULL,
      updated_at = now()
  WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'ok', true,
    'analysis_id', v_analysis_id,
    'alerts_inserted', v_inserted_alerts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.completar_customer_interaction_job(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.completar_customer_interaction_job(uuid, jsonb, jsonb) TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Alertas: updated_at, auditoría de cambios y RLS
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.customer_experience_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cea_updated_at ON public.customer_experience_alerts;
CREATE TRIGGER trg_cea_updated_at
BEFORE UPDATE ON public.customer_experience_alerts
FOR EACH ROW EXECUTE FUNCTION public.customer_experience_touch_updated_at();

DROP TRIGGER IF EXISTS trg_ci_updated_at ON public.customer_interactions;
CREATE TRIGGER trg_ci_updated_at
BEFORE UPDATE ON public.customer_interactions
FOR EACH ROW EXECUTE FUNCTION public.customer_experience_touch_updated_at();

DROP TRIGGER IF EXISTS trg_cij_updated_at ON public.customer_interaction_jobs;
CREATE TRIGGER trg_cij_updated_at
BEFORE UPDATE ON public.customer_interaction_jobs
FOR EACH ROW EXECUTE FUNCTION public.customer_experience_touch_updated_at();

DROP TRIGGER IF EXISTS trg_csa_updated_at ON public.customer_sentiment_analyses;
CREATE TRIGGER trg_csa_updated_at
BEFORE UPDATE ON public.customer_sentiment_analyses
FOR EACH ROW EXECUTE FUNCTION public.customer_experience_touch_updated_at();

CREATE OR REPLACE FUNCTION public.registrar_evento_alerta_experiencia()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.customer_experience_alert_events (
      alert_id, actor_id, action, to_status, metadata
    ) VALUES (
      NEW.id, auth.uid(), 'created', NEW.status,
      jsonb_build_object('severity', NEW.severity, 'alert_type', NEW.alert_type)
    );
    RETURN NEW;
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.customer_experience_alert_events (
      alert_id, actor_id, action, from_status, to_status
    ) VALUES (
      NEW.id, auth.uid(), 'status_changed', OLD.status, NEW.status
    );
  END IF;

  IF OLD.assigned_to IS DISTINCT FROM NEW.assigned_to THEN
    INSERT INTO public.customer_experience_alert_events (
      alert_id, actor_id, action, metadata
    ) VALUES (
      NEW.id, auth.uid(), 'assigned',
      jsonb_build_object('assigned_to', NEW.assigned_to)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cea_eventos ON public.customer_experience_alerts;
CREATE TRIGGER trg_cea_eventos
AFTER INSERT OR UPDATE ON public.customer_experience_alerts
FOR EACH ROW EXECUTE FUNCTION public.registrar_evento_alerta_experiencia();

-- RLS: los análisis son información interna de Komanda (solo staff de soporte).
ALTER TABLE public.customer_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_sentiment_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_experience_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_experience_alert_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_interaction_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ci_select_staff ON public.customer_interactions;
CREATE POLICY ci_select_staff ON public.customer_interactions
  FOR SELECT TO authenticated
  USING ((SELECT public.portal_is_support_staff()));

DROP POLICY IF EXISTS csa_select_staff ON public.customer_sentiment_analyses;
CREATE POLICY csa_select_staff ON public.customer_sentiment_analyses
  FOR SELECT TO authenticated
  USING ((SELECT public.portal_is_support_staff()));

DROP POLICY IF EXISTS cea_select_staff ON public.customer_experience_alerts;
CREATE POLICY cea_select_staff ON public.customer_experience_alerts
  FOR SELECT TO authenticated
  USING ((SELECT public.portal_is_support_staff()));

DROP POLICY IF EXISTS cea_update_staff ON public.customer_experience_alerts;
CREATE POLICY cea_update_staff ON public.customer_experience_alerts
  FOR UPDATE TO authenticated
  USING ((SELECT public.is_technician_or_admin()))
  WITH CHECK ((SELECT public.is_technician_or_admin()));

DROP POLICY IF EXISTS ceae_select_staff ON public.customer_experience_alert_events;
CREATE POLICY ceae_select_staff ON public.customer_experience_alert_events
  FOR SELECT TO authenticated
  USING ((SELECT public.portal_is_support_staff()));

DROP POLICY IF EXISTS cij_select_staff ON public.customer_interaction_jobs;
CREATE POLICY cij_select_staff ON public.customer_interaction_jobs
  FOR SELECT TO authenticated
  USING ((SELECT public.portal_is_support_staff()));

-- Privilegios mínimos: lectura para staff autenticado, escritura vía service_role.
REVOKE ALL ON public.customer_interactions FROM anon, authenticated;
REVOKE ALL ON public.customer_sentiment_analyses FROM anon, authenticated;
REVOKE ALL ON public.customer_experience_alerts FROM anon, authenticated;
REVOKE ALL ON public.customer_experience_alert_events FROM anon, authenticated;
REVOKE ALL ON public.customer_interaction_jobs FROM anon, authenticated;

GRANT SELECT ON public.customer_interactions TO authenticated;
GRANT SELECT ON public.customer_sentiment_analyses TO authenticated;
GRANT SELECT ON public.customer_experience_alerts TO authenticated;
-- Solo columnas de seguimiento humano; evidencia, vínculo con ticket/análisis,
-- tipo, severidad y dedupe_key no son escribibles por authenticated.
GRANT UPDATE (status, assigned_to, acknowledged_by, acknowledged_at, resolved_at)
  ON public.customer_experience_alerts TO authenticated;
GRANT SELECT ON public.customer_experience_alert_events TO authenticated;
GRANT SELECT ON public.customer_interaction_jobs TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_interactions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_sentiment_analyses TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_experience_alerts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_experience_alert_events TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.customer_interaction_jobs TO service_role;

-- ----------------------------------------------------------------------------
-- 6. Vista de lectura (SECURITY INVOKER para respetar RLS del llamador)
--    y RPCs de métricas deterministas
-- ----------------------------------------------------------------------------

CREATE OR REPLACE VIEW public.v_customer_experience_interactions
WITH (security_invoker = true) AS
SELECT
  i.id AS interaction_id,
  i.ticket_id,
  i.channel,
  i.source_type,
  i.source_id,
  i.source_message_id,
  i.speaker_role,
  i.author_user_id,
  i.occurred_at,
  i.content_hash,
  i.content_length,
  i.processing_status,
  i.last_error,
  a.id AS analysis_id,
  a.sentiment,
  a.sentiment_score,
  a.frustration_level,
  a.urgency_level,
  a.experience_risk,
  a.intent,
  a.customer_effort,
  a.clarity_score,
  a.empathy_score,
  a.professionalism_score,
  a.resolution_orientation_score,
  a.next_steps_clarity_score,
  a.follow_up_commitment,
  a.solution_perception,
  a.topics,
  a.evidence,
  a.recommendation,
  a.confidence,
  a.insufficient_evidence,
  a.provider,
  a.model,
  a.prompt_version,
  a.schema_version,
  a.analyzed_at,
  a.tokens_total,
  a.latency_ms,
  a.created_at AS analysis_created_at,
  t.ticket_number,
  t.title AS ticket_title,
  t.status::text AS ticket_status,
  t.priority::text AS priority,
  t.calculated_priority::text AS calculated_priority,
  t.client_id,
  t.contact_id,
  t.branch_id,
  t.assigned_to,
  t.created_at AS ticket_created_at,
  t.closed_at,
  t.sla_due_at,
  t.category_id,
  t.sender_email,
  hc.full_name AS client_name,
  hc.email AS client_email,
  c.full_name AS contact_name,
  c.email AS contact_email,
  b.name AS branch_name,
  acc.commercial_name AS account_name,
  tc.name AS category_name,
  p.full_name AS agent_name
FROM public.customer_interactions i
JOIN public.tickets t ON t.id = i.ticket_id
LEFT JOIN public.helpdesk_clients hc ON hc.id = t.client_id
LEFT JOIN public.contacts c ON c.id = t.contact_id
LEFT JOIN public.branches b ON b.id = t.branch_id
LEFT JOIN public.accounts acc ON acc.id = b.account_id
LEFT JOIN public.ticket_categories tc ON tc.id = t.category_id
LEFT JOIN public.profiles p ON p.id = t.assigned_to
LEFT JOIN LATERAL (
  SELECT sa.*
  FROM public.customer_sentiment_analyses sa
  WHERE sa.interaction_id = i.id
    AND sa.content_hash = i.content_hash
  ORDER BY sa.analyzed_at DESC, sa.created_at DESC
  LIMIT 1
) a ON true;

REVOKE ALL ON public.v_customer_experience_interactions FROM anon;
GRANT SELECT ON public.v_customer_experience_interactions TO authenticated, service_role;

-- Base filtrada reutilizable (mantiene RLS por SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.customer_experience_base(
  p_from timestamptz,
  p_to timestamptz,
  p_client_id uuid DEFAULT NULL,
  p_branch_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL
)
RETURNS SETOF public.v_customer_experience_interactions
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT v.*
  FROM public.v_customer_experience_interactions v
  WHERE v.occurred_at >= p_from
    AND v.occurred_at <= p_to
    AND (p_client_id IS NULL OR v.client_id = p_client_id)
    AND (p_branch_id IS NULL OR v.branch_id = p_branch_id)
    AND (p_channel IS NULL OR v.channel = p_channel)
    AND (p_agent_id IS NULL OR v.assigned_to = p_agent_id);
$$;

REVOKE ALL ON FUNCTION public.customer_experience_base(timestamptz, timestamptz, uuid, uuid, text, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_base(timestamptz, timestamptz, uuid, uuid, text, uuid)
  TO authenticated, service_role;

-- 6.1 Resumen ejecutivo (cobertura, distribución, calidad y señales de riesgo)
CREATE OR REPLACE FUNCTION public.customer_experience_overview(
  p_from timestamptz,
  p_to timestamptz,
  p_client_id uuid DEFAULT NULL,
  p_branch_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_sentiment text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  WITH base AS (
    SELECT * FROM public.customer_experience_base(
      p_from, p_to, p_client_id, p_branch_id, p_channel, p_agent_id
    )
  ),
  relevant AS (
    SELECT * FROM base
    WHERE (p_sentiment IS NULL OR sentiment = p_sentiment)
      AND (p_risk IS NULL OR experience_risk = p_risk)
  ),
  coverage AS (
    SELECT
      count(*) FILTER (WHERE speaker_role = 'customer') AS customer_eligible,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL) AS customer_analyzed,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND insufficient_evidence) AS customer_insufficient,
      count(*) FILTER (WHERE speaker_role = 'agent') AS agent_eligible,
      count(*) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL) AS agent_analyzed,
      count(*) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL AND insufficient_evidence) AS agent_insufficient
    FROM base
  ),
  sentiment_counts AS (
    SELECT
      count(*) FILTER (WHERE analysis_id IS NOT NULL) AS analyzed,
      count(*) FILTER (WHERE sentiment = 'positive') AS positive,
      count(*) FILTER (WHERE sentiment = 'neutral') AS neutral,
      count(*) FILTER (WHERE sentiment = 'negative') AS negative,
      count(*) FILTER (WHERE sentiment = 'mixed') AS mixed,
      count(*) FILTER (WHERE sentiment = 'undetermined') AS undetermined,
      count(*) FILTER (WHERE frustration_level IN ('high', 'critical')) AS high_frustration,
      round(avg(sentiment_score)::numeric, 1) AS avg_sentiment_score
    FROM relevant
    WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL
  ),
  agent_metrics AS (
    SELECT
      count(*) FILTER (WHERE analysis_id IS NOT NULL) AS analyzed,
      round(avg(clarity_score)::numeric, 1) AS avg_clarity,
      round(avg(empathy_score)::numeric, 1) AS avg_empathy,
      round(avg(professionalism_score)::numeric, 1) AS avg_professionalism,
      round(avg(resolution_orientation_score)::numeric, 1) AS avg_resolution_orientation,
      round(avg(next_steps_clarity_score)::numeric, 1) AS avg_next_steps_clarity,
      count(*) FILTER (WHERE follow_up_commitment IS TRUE) AS follow_up_count,
      count(*) FILTER (WHERE next_steps_clarity_score IS NOT NULL AND next_steps_clarity_score < 60) AS low_next_steps,
      count(*) FILTER (
        WHERE COALESCE(clarity_score, 100) < 60
           OR COALESCE(empathy_score, 100) < 60
           OR COALESCE(next_steps_clarity_score, 100) < 60
           OR experience_risk IN ('high', 'critical')
      ) AS improvement_opportunities
    FROM relevant
    WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL
  ),
  risk_signals AS (
    SELECT
      count(DISTINCT ticket_id) FILTER (
        WHERE experience_risk IN ('high', 'critical')
           OR frustration_level IN ('high', 'critical')
      ) AS risky_tickets,
      count(DISTINCT COALESCE(client_id::text, contact_id::text, ticket_id::text)) FILTER (
        WHERE experience_risk IN ('high', 'critical')
           OR frustration_level IN ('high', 'critical')
      ) AS clients_at_risk,
      count(DISTINCT ticket_id) FILTER (
        WHERE ticket_status = 'cerrado'
          AND speaker_role = 'customer'
          AND COALESCE(solution_perception, 'insufficient_evidence')
              IN ('not_confirmed', 'insufficient_evidence')
      ) AS closed_without_confirmation
    FROM relevant
    WHERE analysis_id IS NOT NULL
  ),
  unanswered AS (
    SELECT count(DISTINCT i.ticket_id) AS total
    FROM base i
    WHERE i.speaker_role = 'customer'
      AND i.ticket_status <> 'cerrado'
      AND i.occurred_at <= now() - interval '24 hours'
      AND NOT EXISTS (
        SELECT 1
        FROM public.customer_interactions ia
        WHERE ia.ticket_id = i.ticket_id
          AND ia.speaker_role = 'agent'
          AND ia.occurred_at > i.occurred_at
      )
  ),
  customer_scores AS (
    SELECT
      ticket_id,
      sentiment_score,
      row_number() OVER (PARTITION BY ticket_id ORDER BY occurred_at, analysis_created_at) AS rn,
      count(*) OVER (PARTITION BY ticket_id) AS total
    FROM relevant
    WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment_score IS NOT NULL
  ),
  ticket_evolution AS (
    SELECT ticket_id,
      max(sentiment_score) FILTER (WHERE rn = 1) AS first_score,
      max(sentiment_score) FILTER (WHERE rn = total) AS last_score,
      max(total) AS total
    FROM customer_scores
    GROUP BY ticket_id
  ),
  evolution_counts AS (
    SELECT
      count(*) FILTER (WHERE total >= 2) AS with_evolution,
      count(*) FILTER (WHERE total >= 2 AND last_score - first_score >= 15) AS improving,
      count(*) FILTER (WHERE total >= 2 AND last_score - first_score <= -15) AS deteriorating
    FROM ticket_evolution
  ),
  ticket_first_response AS (
    SELECT DISTINCT i.ticket_id
    FROM base i
  ),
  sla_buckets AS (
    SELECT
      tf.ticket_id,
      (t.sla_due_at IS NOT NULL) AS sla_measurable,
      (
        t.sla_due_at IS NOT NULL AND (
          (SELECT min(ia.occurred_at) FROM public.customer_interactions ia
           WHERE ia.ticket_id = t.id AND ia.speaker_role = 'agent') IS NULL
          OR (SELECT min(ia.occurred_at) FROM public.customer_interactions ia
              WHERE ia.ticket_id = t.id AND ia.speaker_role = 'agent') > t.sla_due_at
        )
      ) AS sla_breached
    FROM ticket_first_response tf
    JOIN public.tickets t ON t.id = tf.ticket_id
  ),
  sla_negative AS (
    SELECT
      sb.ticket_id,
      sb.sla_measurable,
      sb.sla_breached,
      bool_or(r.sentiment = 'negative') AS has_negative
    FROM sla_buckets sb
    LEFT JOIN relevant r
      ON r.ticket_id = sb.ticket_id
     AND r.speaker_role = 'customer'
     AND r.analysis_id IS NOT NULL
    GROUP BY sb.ticket_id, sb.sla_measurable, sb.sla_breached
  ),
  sla_corr AS (
    SELECT
      count(*) FILTER (WHERE sla_measurable) AS measurable_tickets,
      count(*) FILTER (WHERE sla_measurable AND sla_breached) AS breached_tickets,
      count(*) FILTER (WHERE sla_measurable AND sla_breached AND has_negative IS TRUE) AS breached_negative,
      count(*) FILTER (WHERE sla_measurable AND NOT sla_breached AND has_negative IS TRUE) AS ok_negative,
      count(*) FILTER (WHERE sla_measurable AND sla_breached AND has_negative IS FALSE) AS breached_other,
      count(*) FILTER (WHERE sla_measurable AND NOT sla_breached AND has_negative IS FALSE) AS ok_other
    FROM sla_negative
  ),
  resolution_base AS (
    SELECT DISTINCT ON (r.ticket_id)
      r.ticket_id,
      r.ticket_status,
      r.closed_at,
      r.ticket_created_at,
      r.sentiment
    FROM relevant r
    WHERE r.speaker_role = 'customer' AND r.analysis_id IS NOT NULL
    ORDER BY r.ticket_id, r.occurred_at DESC, r.analysis_created_at DESC
  ),
  resolution_corr AS (
    SELECT
      count(*) FILTER (WHERE ticket_status = 'cerrado' AND closed_at IS NOT NULL AND sentiment = 'negative') AS negative_closed,
      round(avg(EXTRACT(EPOCH FROM (closed_at - ticket_created_at)) / 3600.0)
        FILTER (WHERE ticket_status = 'cerrado' AND closed_at IS NOT NULL AND sentiment = 'negative'), 1) AS negative_avg_hours,
      count(*) FILTER (WHERE ticket_status = 'cerrado' AND closed_at IS NOT NULL AND sentiment <> 'negative') AS other_closed,
      round(avg(EXTRACT(EPOCH FROM (closed_at - ticket_created_at)) / 3600.0)
        FILTER (WHERE ticket_status = 'cerrado' AND closed_at IS NOT NULL AND sentiment <> 'negative'), 1) AS other_avg_hours
    FROM resolution_base
  ),
  alerts AS (
    SELECT
      count(*) FILTER (WHERE a.status = 'new') AS new_alerts,
      count(*) FILTER (WHERE a.status IN ('new', 'acknowledged', 'in_progress')) AS open_alerts
    FROM public.customer_experience_alerts a
    JOIN public.tickets t ON t.id = a.ticket_id
    LEFT JOIN public.customer_interactions ci ON ci.id = a.interaction_id
    LEFT JOIN public.customer_sentiment_analyses sa ON sa.id = a.analysis_id
    WHERE a.created_at >= p_from AND a.created_at <= p_to
      AND (p_client_id IS NULL OR t.client_id = p_client_id)
      AND (p_branch_id IS NULL OR t.branch_id = p_branch_id)
      AND (p_channel IS NULL OR ci.channel = p_channel)
      AND (p_sentiment IS NULL OR sa.sentiment = p_sentiment)
      AND (p_risk IS NULL OR sa.experience_risk = p_risk)
      AND (p_agent_id IS NULL OR t.assigned_to = p_agent_id)
  ),
  last_update AS (
    SELECT max(analyzed_at) AS last_analyzed_at FROM base
  ),
  capture AS (
    SELECT min(occurred_at) AS started_at
    FROM public.customer_interactions
  )
  SELECT jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'filters', jsonb_build_object(
      'client_id', p_client_id, 'branch_id', p_branch_id, 'channel', p_channel,
      'sentiment', p_sentiment, 'risk', p_risk, 'agent_id', p_agent_id
    ),
    'coverage', jsonb_build_object(
      'customer', jsonb_build_object(
        'eligible', (SELECT customer_eligible FROM coverage),
        'analyzed', (SELECT customer_analyzed FROM coverage),
        'insufficient_evidence', (SELECT customer_insufficient FROM coverage),
        'coverage_pct', CASE WHEN (SELECT customer_eligible FROM coverage) > 0
          THEN round((SELECT customer_analyzed FROM coverage)::numeric * 100.0
                     / (SELECT customer_eligible FROM coverage), 1) ELSE NULL END
      ),
      'agent', jsonb_build_object(
        'eligible', (SELECT agent_eligible FROM coverage),
        'analyzed', (SELECT agent_analyzed FROM coverage),
        'insufficient_evidence', (SELECT agent_insufficient FROM coverage),
        'coverage_pct', CASE WHEN (SELECT agent_eligible FROM coverage) > 0
          THEN round((SELECT agent_analyzed FROM coverage)::numeric * 100.0
                     / (SELECT agent_eligible FROM coverage), 1) ELSE NULL END
      )
    ),
    'customer_sentiment', jsonb_build_object(
      'analyzed', (SELECT analyzed FROM sentiment_counts),
      'distribution', jsonb_build_object(
        'positive', (SELECT positive FROM sentiment_counts),
        'neutral', (SELECT neutral FROM sentiment_counts),
        'negative', (SELECT negative FROM sentiment_counts),
        'mixed', (SELECT mixed FROM sentiment_counts),
        'undetermined', (SELECT undetermined FROM sentiment_counts)
      ),
      'distribution_pct', jsonb_build_object(
        'positive', CASE WHEN (SELECT analyzed FROM sentiment_counts) > 0
          THEN round((SELECT positive FROM sentiment_counts)::numeric * 100.0 / (SELECT analyzed FROM sentiment_counts), 1) ELSE NULL END,
        'neutral', CASE WHEN (SELECT analyzed FROM sentiment_counts) > 0
          THEN round((SELECT neutral FROM sentiment_counts)::numeric * 100.0 / (SELECT analyzed FROM sentiment_counts), 1) ELSE NULL END,
        'negative', CASE WHEN (SELECT analyzed FROM sentiment_counts) > 0
          THEN round((SELECT negative FROM sentiment_counts)::numeric * 100.0 / (SELECT analyzed FROM sentiment_counts), 1) ELSE NULL END,
        'mixed', CASE WHEN (SELECT analyzed FROM sentiment_counts) > 0
          THEN round((SELECT mixed FROM sentiment_counts)::numeric * 100.0 / (SELECT analyzed FROM sentiment_counts), 1) ELSE NULL END,
        'undetermined', CASE WHEN (SELECT analyzed FROM sentiment_counts) > 0
          THEN round((SELECT undetermined FROM sentiment_counts)::numeric * 100.0 / (SELECT analyzed FROM sentiment_counts), 1) ELSE NULL END
      ),
      'avg_sentiment_score', (SELECT avg_sentiment_score FROM sentiment_counts),
      'high_frustration', (SELECT high_frustration FROM sentiment_counts),
      'frustration_index', CASE WHEN (SELECT analyzed FROM sentiment_counts) > 0
        THEN round((SELECT high_frustration FROM sentiment_counts)::numeric * 100.0
                   / (SELECT analyzed FROM sentiment_counts), 1) ELSE NULL END
    ),
    'agent_communication', jsonb_build_object(
      'analyzed', (SELECT analyzed FROM agent_metrics),
      'avg_clarity', (SELECT avg_clarity FROM agent_metrics),
      'avg_empathy', (SELECT avg_empathy FROM agent_metrics),
      'avg_professionalism', (SELECT avg_professionalism FROM agent_metrics),
      'avg_resolution_orientation', (SELECT avg_resolution_orientation FROM agent_metrics),
      'avg_next_steps_clarity', (SELECT avg_next_steps_clarity FROM agent_metrics),
      'follow_up_commitment_pct', CASE WHEN (SELECT analyzed FROM agent_metrics) > 0
        THEN round((SELECT follow_up_count FROM agent_metrics)::numeric * 100.0
                   / (SELECT analyzed FROM agent_metrics), 1) ELSE NULL END,
      'low_next_steps', (SELECT low_next_steps FROM agent_metrics),
      'improvement_opportunities', (SELECT improvement_opportunities FROM agent_metrics)
    ),
    'experience', jsonb_build_object(
      'risky_tickets', (SELECT risky_tickets FROM risk_signals),
      'clients_at_risk', (SELECT clients_at_risk FROM risk_signals),
      'closed_without_confirmation', (SELECT closed_without_confirmation FROM risk_signals),
      'unanswered_conversations', (SELECT total FROM unanswered),
      'tickets_with_evolution', (SELECT with_evolution FROM evolution_counts),
      'tickets_improving', (SELECT improving FROM evolution_counts),
      'tickets_deteriorating', (SELECT deteriorating FROM evolution_counts),
      'alerts_new', (SELECT new_alerts FROM alerts),
      'alerts_open', (SELECT open_alerts FROM alerts)
    ),
    'correlations', jsonb_build_object(
      'note', 'Asociaciones descriptivas del periodo; no implican causalidad.',
      'sla_vs_sentiment', jsonb_build_object(
        'measurable_tickets', (SELECT measurable_tickets FROM sla_corr),
        'breached_tickets', (SELECT breached_tickets FROM sla_corr),
        'breached_negative', (SELECT breached_negative FROM sla_corr),
        'breached_analyzed', (SELECT COALESCE(breached_negative, 0) + COALESCE(breached_other, 0) FROM sla_corr),
        'ok_negative', (SELECT ok_negative FROM sla_corr),
        'ok_analyzed', (SELECT COALESCE(ok_negative, 0) + COALESCE(ok_other, 0) FROM sla_corr),
        'breached_negative_pct', CASE WHEN COALESCE((SELECT breached_negative FROM sla_corr), 0) + COALESCE((SELECT breached_other FROM sla_corr), 0) > 0
          THEN round((SELECT breached_negative FROM sla_corr)::numeric * 100.0
                     / ((SELECT breached_negative FROM sla_corr) + (SELECT breached_other FROM sla_corr)), 1) ELSE NULL END,
        'ok_negative_pct', CASE WHEN COALESCE((SELECT ok_negative FROM sla_corr), 0) + COALESCE((SELECT ok_other FROM sla_corr), 0) > 0
          THEN round((SELECT ok_negative FROM sla_corr)::numeric * 100.0
                     / ((SELECT ok_negative FROM sla_corr) + (SELECT ok_other FROM sla_corr)), 1) ELSE NULL END
      ),
      'resolution_vs_sentiment', jsonb_build_object(
        'negative_closed', (SELECT negative_closed FROM resolution_corr),
        'negative_avg_hours', (SELECT negative_avg_hours FROM resolution_corr),
        'other_closed', (SELECT other_closed FROM resolution_corr),
        'other_avg_hours', (SELECT other_avg_hours FROM resolution_corr)
      )
    ),
    'last_updated_at', (SELECT last_analyzed_at FROM last_update),
    'data_quality', jsonb_build_object(
      'capture_started_at', (SELECT started_at FROM capture),
      'period_precedes_capture', COALESCE(
        (SELECT started_at FROM capture) IS NOT NULL
        AND p_from < (SELECT started_at FROM capture),
        false
      ),
      'coverage_basis', 'captured_interactions',
      'note', 'Las métricas solo incluyen interacciones capturadas desde la activación del módulo de experiencia; periodos anteriores pueden estar incompletos. El backfill histórico es manual y explícito.'
    )
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.customer_experience_overview(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_overview(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid)
  TO authenticated, service_role;

-- 6.2 Tendencias por día
CREATE OR REPLACE FUNCTION public.customer_experience_trends(
  p_from timestamptz,
  p_to timestamptz,
  p_client_id uuid DEFAULT NULL,
  p_branch_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_sentiment text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL
)
RETURNS TABLE (
  bucket date,
  eligible_customer bigint,
  analyzed_customer bigint,
  positive bigint,
  neutral bigint,
  negative bigint,
  mixed bigint,
  undetermined bigint,
  avg_sentiment_score numeric,
  high_frustration bigint,
  eligible_agent bigint,
  analyzed_agent bigint,
  avg_clarity numeric,
  avg_empathy numeric,
  avg_professionalism numeric,
  avg_resolution_orientation numeric,
  avg_next_steps_clarity numeric
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  WITH base AS (
    SELECT * FROM public.customer_experience_base(
      p_from, p_to, p_client_id, p_branch_id, p_channel, p_agent_id
    )
  ),
  filtered AS (
    SELECT * FROM base
    WHERE (p_sentiment IS NULL OR sentiment = p_sentiment)
      AND (p_risk IS NULL OR experience_risk = p_risk)
  )
  SELECT
    (occurred_at AT TIME ZONE 'UTC')::date AS bucket,
    count(*) FILTER (WHERE speaker_role = 'customer') AS eligible_customer,
    count(*) FILTER (
      WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL
    ) AS analyzed_customer,
    count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment = 'positive') AS positive,
    count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment = 'neutral') AS neutral,
    count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment = 'negative') AS negative,
    count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment = 'mixed') AS mixed,
    count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment = 'undetermined') AS undetermined,
    round(avg(sentiment_score) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_sentiment_score,
    count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND frustration_level IN ('high', 'critical')) AS high_frustration,
    count(*) FILTER (WHERE speaker_role = 'agent') AS eligible_agent,
    count(*) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL) AS analyzed_agent,
    round(avg(clarity_score) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_clarity,
    round(avg(empathy_score) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_empathy,
    round(avg(professionalism_score) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_professionalism,
    round(avg(resolution_orientation_score) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_resolution_orientation,
    round(avg(next_steps_clarity_score) FILTER (WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_next_steps_clarity
  FROM filtered
  GROUP BY (occurred_at AT TIME ZONE 'UTC')::date
  ORDER BY bucket;
$$;

REVOKE ALL ON FUNCTION public.customer_experience_trends(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_trends(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid)
  TO authenticated, service_role;

-- 6.3 Tickets y clientes en riesgo / seguimiento operativo
-- Helpers de prioridad para clasificación de riesgo (evitan comparar texto)
CREATE OR REPLACE FUNCTION public.lc_risk_rank(p text)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END;
$$;

CREATE OR REPLACE FUNCTION public.lc_frustration_rank(p text)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE p WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1 ELSE 0 END;
$$;

CREATE OR REPLACE FUNCTION public.customer_experience_risk_tickets(
  p_from timestamptz,
  p_to timestamptz,
  p_client_id uuid DEFAULT NULL,
  p_branch_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_sentiment text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 50
)
RETURNS TABLE (
  ticket_id uuid,
  ticket_number text,
  ticket_title text,
  ticket_status text,
  priority text,
  calculated_priority text,
  client_id uuid,
  client_name text,
  contact_name text,
  branch_name text,
  assigned_to uuid,
  agent_name text,
  last_customer_at timestamptz,
  customer_interactions bigint,
  analyzed_customer bigint,
  negative_count bigint,
  high_frustration_count bigint,
  avg_sentiment_score numeric,
  last_sentiment text,
  last_frustration text,
  last_experience_risk text,
  last_solution_perception text,
  last_confidence numeric,
  last_evidence jsonb,
  last_recommendation text,
  evolution text,
  unanswered boolean,
  communication_gap boolean,
  risk_level text,
  risk_reasons text[]
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  WITH base AS MATERIALIZED (
    SELECT * FROM public.customer_experience_base(
      p_from, p_to, p_client_id, p_branch_id, p_channel, p_agent_id
    )
  ),
  ticket_info AS (
    SELECT DISTINCT ON (ticket_id)
      ticket_id, ticket_number, ticket_title, ticket_status, priority,
      calculated_priority, client_id, client_name, contact_name, branch_name,
      assigned_to, agent_name
    FROM base
    ORDER BY ticket_id
  ),
  agg AS (
    SELECT
      ticket_id,
      max(occurred_at) FILTER (WHERE speaker_role = 'customer') AS last_customer_at,
      count(*) FILTER (WHERE speaker_role = 'customer') AS customer_interactions,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL) AS analyzed_customer,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment = 'negative') AS negative_count,
      count(*) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND frustration_level IN ('high', 'critical')) AS high_frustration_count,
      round(avg(sentiment_score) FILTER (WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL)::numeric, 1) AS avg_sentiment_score
    FROM base
    GROUP BY ticket_id
  ),
  last_customer AS (
    SELECT DISTINCT ON (ticket_id)
      ticket_id, sentiment, frustration_level, experience_risk, solution_perception,
      confidence, evidence, recommendation
    FROM base
    WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL
    ORDER BY ticket_id, occurred_at DESC, analysis_created_at DESC
  ),
  scores_ranked AS (
    SELECT
      ticket_id, sentiment_score,
      row_number() OVER (PARTITION BY ticket_id ORDER BY occurred_at, analysis_created_at) AS rn,
      count(*) OVER (PARTITION BY ticket_id) AS total
    FROM base
    WHERE speaker_role = 'customer' AND analysis_id IS NOT NULL AND sentiment_score IS NOT NULL
  ),
  scores AS (
    SELECT
      ticket_id,
      max(total) AS total,
      max(sentiment_score) FILTER (WHERE rn = 1) AS first_score,
      max(sentiment_score) FILTER (WHERE rn = total) AS last_score
    FROM scores_ranked
    GROUP BY ticket_id
  ),
  agent_gaps AS (
    SELECT ticket_id,
      bool_or(
        COALESCE(next_steps_clarity_score, 100) < 60
        OR COALESCE(clarity_score, 100) < 60
        OR experience_risk IN ('high', 'critical')
      ) AS communication_gap
    FROM base
    WHERE speaker_role = 'agent' AND analysis_id IS NOT NULL
    GROUP BY ticket_id
  ),
  computed AS (
    SELECT
      ti.*,
      ag.last_customer_at,
      COALESCE(ag.customer_interactions, 0)::bigint AS customer_interactions,
      COALESCE(ag.analyzed_customer, 0)::bigint AS analyzed_customer,
      COALESCE(ag.negative_count, 0)::bigint AS negative_count,
      COALESCE(ag.high_frustration_count, 0)::bigint AS high_frustration_count,
      ag.avg_sentiment_score,
      lc.sentiment AS last_sentiment,
      lc.frustration_level AS last_frustration,
      lc.experience_risk AS last_experience_risk,
      lc.solution_perception AS last_solution_perception,
      lc.confidence AS last_confidence,
      COALESCE(lc.evidence, '[]'::jsonb) AS last_evidence,
      lc.recommendation AS last_recommendation,
      CASE
        WHEN COALESCE(sc.total, 0) < 2 OR sc.first_score IS NULL OR sc.last_score IS NULL THEN 'indeterminate'
        WHEN sc.last_score - sc.first_score >= 15 THEN 'improving'
        WHEN sc.last_score - sc.first_score <= -15 THEN 'deteriorating'
        ELSE 'stable'
      END AS evolution,
      (
        ti.ticket_status <> 'cerrado'
        AND ag.last_customer_at IS NOT NULL
        AND ag.last_customer_at <= now() - interval '24 hours'
        AND NOT EXISTS (
          SELECT 1 FROM public.customer_interactions ia
          WHERE ia.ticket_id = ti.ticket_id
            AND ia.speaker_role = 'agent'
            AND ia.occurred_at > ag.last_customer_at
        )
      ) AS unanswered,
      COALESCE(gap.communication_gap, false) AS communication_gap
    FROM ticket_info ti
    LEFT JOIN agg ag ON ag.ticket_id = ti.ticket_id
    LEFT JOIN last_customer lc ON lc.ticket_id = ti.ticket_id
    LEFT JOIN scores sc ON sc.ticket_id = ti.ticket_id
    LEFT JOIN agent_gaps gap ON gap.ticket_id = ti.ticket_id
  ),
  classified AS (
    SELECT c.*,
      CASE
        WHEN lc_risk_rank(c.last_experience_risk) >= 4
          OR lc_frustration_rank(c.last_frustration) >= 4
          OR (c.negative_count >= 2 AND c.high_frustration_count >= 2) THEN 'critical'
        WHEN lc_risk_rank(c.last_experience_risk) = 3
          OR lc_frustration_rank(c.last_frustration) = 3
          OR c.negative_count >= 2 THEN 'high'
        WHEN c.last_sentiment IN ('negative', 'mixed') OR c.negative_count >= 1 THEN 'medium'
        ELSE 'low'
      END AS risk_level,
      array_remove(ARRAY[
        CASE WHEN c.high_frustration_count > 0 OR c.last_frustration IN ('high', 'critical')
          THEN 'Frustración alta' END,
        CASE WHEN c.last_sentiment = 'negative' THEN 'Sentimiento negativo' END,
        CASE WHEN c.last_experience_risk IN ('high', 'critical') THEN 'Riesgo de experiencia alto' END,
        CASE WHEN c.communication_gap THEN 'Brecha comunicativa del agente' END,
        CASE WHEN c.unanswered THEN 'Conversación sin respuesta' END,
        CASE WHEN c.ticket_status = 'cerrado'
              AND c.last_solution_perception IN ('not_confirmed', 'insufficient_evidence')
          THEN 'Cierre sin confirmación suficiente' END,
        CASE WHEN c.evolution = 'deteriorating' THEN 'Evolución en deterioro' END,
        CASE WHEN c.negative_count >= 2 THEN 'Reincidencia negativa' END
      ], NULL) AS risk_reasons
    FROM computed c
  )
  SELECT
    ticket_id, ticket_number, ticket_title, ticket_status, priority,
    calculated_priority, client_id, client_name, contact_name, branch_name,
    assigned_to, agent_name, last_customer_at, customer_interactions,
    analyzed_customer, negative_count, high_frustration_count,
    avg_sentiment_score, last_sentiment, last_frustration, last_experience_risk,
    last_solution_perception, last_confidence, last_evidence, last_recommendation,
    evolution, unanswered, communication_gap, risk_level, risk_reasons
  FROM classified
  WHERE (p_sentiment IS NULL OR last_sentiment = p_sentiment)
    AND (p_risk IS NULL OR risk_level = p_risk)
    AND cardinality(risk_reasons) > 0
  ORDER BY
    CASE risk_level
      WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END DESC,
    negative_count DESC,
    last_customer_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);
$$;

REVOKE ALL ON FUNCTION public.customer_experience_risk_tickets(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_risk_tickets(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid, integer)
  TO authenticated, service_role;

-- 6.3.1 Feed filtrado de alertas (misma semántica de filtros que el resto)
CREATE OR REPLACE FUNCTION public.customer_experience_alerts_feed(
  p_from timestamptz,
  p_to timestamptz,
  p_client_id uuid DEFAULT NULL,
  p_branch_id uuid DEFAULT NULL,
  p_channel text DEFAULT NULL,
  p_sentiment text DEFAULT NULL,
  p_risk text DEFAULT NULL,
  p_agent_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 100
)
RETURNS TABLE (
  id uuid,
  ticket_id uuid,
  interaction_id uuid,
  analysis_id uuid,
  alert_type text,
  severity text,
  title text,
  description text,
  evidence jsonb,
  recommendation text,
  status text,
  assigned_to uuid,
  acknowledged_by uuid,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  dedupe_key text,
  created_at timestamptz,
  updated_at timestamptz,
  ticket_number text,
  ticket_title text,
  ticket_client_id uuid,
  ticket_branch_id uuid,
  ticket_assigned_to uuid,
  client_name text,
  contact_name text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT
    a.id, a.ticket_id, a.interaction_id, a.analysis_id,
    a.alert_type, a.severity, a.title, a.description, a.evidence,
    a.recommendation, a.status, a.assigned_to, a.acknowledged_by,
    a.acknowledged_at, a.resolved_at, a.dedupe_key, a.created_at,
    a.updated_at,
    t.ticket_number, t.title AS ticket_title,
    t.client_id AS ticket_client_id, t.branch_id AS ticket_branch_id,
    t.assigned_to AS ticket_assigned_to,
    hc.full_name AS client_name, c.full_name AS contact_name
  FROM public.customer_experience_alerts a
  JOIN public.tickets t ON t.id = a.ticket_id
  LEFT JOIN public.customer_interactions ci ON ci.id = a.interaction_id
  LEFT JOIN public.customer_sentiment_analyses sa ON sa.id = a.analysis_id
  LEFT JOIN public.helpdesk_clients hc ON hc.id = t.client_id
  LEFT JOIN public.contacts c ON c.id = t.contact_id
  WHERE a.created_at >= p_from
    AND a.created_at <= p_to
    AND (p_client_id IS NULL OR t.client_id = p_client_id)
    AND (p_branch_id IS NULL OR t.branch_id = p_branch_id)
    AND (p_channel IS NULL OR ci.channel = p_channel)
    AND (p_sentiment IS NULL OR sa.sentiment = p_sentiment)
    AND (p_risk IS NULL OR sa.experience_risk = p_risk)
    AND (p_agent_id IS NULL OR t.assigned_to = p_agent_id)
  ORDER BY a.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 200);
$$;

REVOKE ALL ON FUNCTION public.customer_experience_alerts_feed(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_alerts_feed(timestamptz, timestamptz, uuid, uuid, text, text, text, uuid, integer)
  TO authenticated, service_role;

-- 6.4 Timeline de experiencia por ticket (también protege evidencia por RLS)
CREATE OR REPLACE FUNCTION public.customer_experience_ticket_timeline(p_ticket_id uuid)
RETURNS TABLE (
  interaction_id uuid,
  ticket_id uuid,
  channel text,
  source_type text,
  source_id uuid,
  speaker_role text,
  occurred_at timestamptz,
  processing_status text,
  analysis_id uuid,
  sentiment text,
  sentiment_score numeric,
  frustration_level text,
  urgency_level text,
  experience_risk text,
  intent text,
  customer_effort text,
  clarity_score numeric,
  empathy_score numeric,
  professionalism_score numeric,
  resolution_orientation_score numeric,
  next_steps_clarity_score numeric,
  follow_up_commitment boolean,
  solution_perception text,
  topics text[],
  evidence jsonb,
  recommendation text,
  confidence numeric,
  insufficient_evidence boolean,
  provider text,
  model text,
  prompt_version text,
  schema_version text,
  analyzed_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = pg_catalog, public
AS $$
  SELECT
    v.interaction_id, v.ticket_id, v.channel, v.source_type, v.source_id,
    v.speaker_role, v.occurred_at, v.processing_status, v.analysis_id,
    v.sentiment, v.sentiment_score, v.frustration_level, v.urgency_level,
    v.experience_risk, v.intent, v.customer_effort, v.clarity_score,
    v.empathy_score, v.professionalism_score, v.resolution_orientation_score,
    v.next_steps_clarity_score, v.follow_up_commitment, v.solution_perception,
    v.topics, v.evidence, v.recommendation, v.confidence,
    v.insufficient_evidence, v.provider, v.model, v.prompt_version,
    v.schema_version, v.analyzed_at
  FROM public.v_customer_experience_interactions v
  WHERE v.ticket_id = p_ticket_id
    AND v.speaker_role IN ('customer', 'agent')
    AND (SELECT public.portal_is_support_staff())
  ORDER BY v.occurred_at ASC, v.interaction_id ASC;
$$;

REVOKE ALL ON FUNCTION public.customer_experience_ticket_timeline(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_ticket_timeline(uuid) TO authenticated, service_role;

-- 6.5 Backfill manual opcional (no se ejecuta automáticamente)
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
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado: se requiere rol admin u owner' USING ERRCODE = '42501';
  END IF;

  FOR v_comment IN
    SELECT tc.id, tc.ticket_id, tc.user_id, tc.comment, tc.is_internal, tc.created_at
    FROM public.ticket_comments tc
    WHERE tc.created_at >= now() - make_interval(days => v_dias)
      AND NOT EXISTS (
        SELECT 1 FROM public.customer_interactions ci
        WHERE ci.source_type = 'ticket_comment' AND ci.source_id = tc.id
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
      AND NOT EXISTS (
        SELECT 1 FROM public.customer_interactions ci
        WHERE ci.source_type = 'ticket_description' AND ci.source_id = t.id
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
        ELSE 'ticket_comment'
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
    'comentarios_encolados', v_comments
  );
END;
$$;

REVOKE ALL ON FUNCTION public.encolar_interacciones_historicas(integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.encolar_interacciones_historicas(integer, integer) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 7. Activación administrativa explícita del procesamiento (sin cron automático)
--    La migración NO programa cron ni activa la IA. Un admin/owner debe invocar
--    `configurar_procesamiento_experiencia(true)` de forma deliberada. Al
--    deshabilitar se desprograma el cron. Secretos esperados en Vault:
--      resumen_itsm_base_url (ya usado por otros crons)
--      intelligence_cron_service_key (service_role key)
--    Si faltan secretos, el job no hace nada y deja aviso.
-- ----------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.normalizar_texto_interaccion(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hash_contenido_interaccion(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.extraer_email_correo_entrante(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.extraer_email_id_comentario(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clasificar_comentario_interaccion(uuid, uuid, boolean, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.clasificar_descripcion_ticket(public.tickets)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_customer_interaction(uuid, text, uuid, text, text, text, uuid, timestamptz, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lc_risk_rank(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.lc_frustration_rank(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lc_risk_rank(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.lc_frustration_rank(text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.configurar_procesamiento_experiencia(p_habilitado boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cron boolean := false;
  v_motivo text := NULL;
  v_pendientes bigint := 0;
  job_rec RECORD;
BEGIN
  IF p_habilitado IS NULL THEN
    RAISE EXCEPTION 'p_habilitado es obligatorio' USING ERRCODE = '22023';
  END IF;
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado: se requiere rol admin u owner' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.knowledge_config (clave, valor, tipo, descripcion)
  VALUES (
    'ia_experiencia_habilitado',
    CASE WHEN p_habilitado THEN 'true' ELSE 'false' END,
    'booleano',
    'Activa el análisis asíncrono de experiencia del cliente (false por defecto; requiere activación administrativa explícita)'
  )
  ON CONFLICT (clave) DO UPDATE SET
    valor = EXCLUDED.valor,
    updated_at = now();

  -- Desprograma cualquier job previo antes de decidir si se programa.
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'process-customer-interaction' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;

    IF p_habilitado THEN
      IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        PERFORM cron.schedule(
          'process-customer-interaction',
          '*/5 * * * *',
          $job$
          DO $inner$
          DECLARE
            base_url TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'resumen_itsm_base_url' LIMIT 1);
            service_key TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'intelligence_cron_service_key' LIMIT 1);
          BEGIN
            IF base_url IS NULL OR service_key IS NULL THEN
              RAISE NOTICE 'process-customer-interaction omitido: faltan secretos resumen_itsm_base_url o intelligence_cron_service_key';
              RETURN;
            END IF;
            PERFORM net.http_post(
              url := base_url || '/functions/v1/process-customer-interaction',
              headers := jsonb_build_object(
                'Content-Type', 'application/json',
                'Authorization', 'Bearer ' || service_key
              ),
              body := jsonb_build_object('batch_size', 5, 'trigger', 'cron')
            );
          END $inner$;
          $job$
        );
        v_cron := true;
      ELSE
        v_motivo := 'pg_net no disponible';
      END IF;
    END IF;
  ELSIF p_habilitado THEN
    v_motivo := 'pg_cron no disponible';
  END IF;

  SELECT count(*) INTO v_pendientes
  FROM public.customer_interaction_jobs
  WHERE status = 'pending';

  RETURN jsonb_build_object(
    'habilitado', p_habilitado,
    'cron_programado', v_cron,
    'motivo', v_motivo,
    'trabajos_pendientes', v_pendientes
  );
END;
$$;

COMMENT ON FUNCTION public.configurar_procesamiento_experiencia(boolean) IS
  'Activa/desactiva el análisis de experiencia y programa/desprograma su cron solo por decisión explícita de admin/owner.';

REVOKE ALL ON FUNCTION public.configurar_procesamiento_experiencia(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.configurar_procesamiento_experiencia(boolean)
  TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';

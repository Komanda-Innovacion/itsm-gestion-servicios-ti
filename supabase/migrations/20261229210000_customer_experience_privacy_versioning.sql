-- ============================================================================
-- Komanda Intelligence Dashboard — Fase 2.2 (privacidad)
-- Versionado del sanitizador, idempotencia y reprocesamiento controlado
-- ============================================================================
--
-- ARCHIVO LOCAL: NO EJECUTADO en esta fase. Requiere aplicación controlada
-- (staging primero, con respaldo y autorización explícita) mediante
-- `supabase db push --dry-run`/`db push --project-ref <staging>`.
--
-- Objetivo (P21-03):
--   1. Persistir `sanitizer_version` en análisis y trabajos.
--   2. Incluir `sanitizer_version` en la identidad única del análisis.
--   3. No reutilizar análisis de versiones anteriores al registrar/reprocesar.
--   4. Exponer identificación de análisis obsoletos y una RPC administrativa
--      explícita de reprocesamiento controlado.
--   5. No reactivar automáticamente trabajos `dead_letter` (en especial los
--      excluidos por privacidad): solo una acción administrativa explícita
--      con `p_incluir_dead_letter = true` puede reencolarlos.
--
-- Impacto:
--   * Agrega columnas con valor por defecto (sin reescribir datos históricos
--     de forma destructiva; los análisis previos quedan como versión '1.0').
--   * Reemplaza la restricción única de `customer_sentiment_analyses`.
--   * Reemplaza funciones RPC existentes (`registrar_customer_interaction`,
--     `completar_customer_interaction_job`, `encolar_interacciones_historicas`)
--     y agrega tres funciones administrativas/internas nuevas.
--   * No elimina ni modifica el contenido original de tickets/comentarios ni
--     tablas de análisis existentes. No crea tablas de correspondencia.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Versiones objetivo del procesamiento (configuración existente)
-- ----------------------------------------------------------------------------
INSERT INTO public.knowledge_config (clave, valor, tipo, descripcion) VALUES
  ('ia_experiencia_prompt_version', '1.1', 'texto', 'Versión de prompt objetivo para análisis de experiencia'),
  ('ia_experiencia_schema_version', '1.0', 'texto', 'Versión de esquema JSON objetivo para análisis de experiencia'),
  ('ia_experiencia_sanitizer_version', '2.0', 'texto', 'Versión del sanitizador objetivo para análisis de experiencia')
ON CONFLICT (clave) DO UPDATE SET
  valor = EXCLUDED.valor,
  tipo = EXCLUDED.tipo,
  descripcion = EXCLUDED.descripcion;

CREATE OR REPLACE FUNCTION public.customer_experience_processing_versions()
RETURNS TABLE (prompt_version text, schema_version text, sanitizer_version text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_prompt_version'),
      '1.1'
    ),
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_schema_version'),
      '1.0'
    ),
    COALESCE(
      (SELECT NULLIF(btrim(kc.valor), '') FROM public.knowledge_config kc
        WHERE kc.clave = 'ia_experiencia_sanitizer_version'),
      '2.0'
    );
$$;

REVOKE ALL ON FUNCTION public.customer_experience_processing_versions()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.customer_experience_processing_versions()
  TO service_role;

-- ----------------------------------------------------------------------------
-- 2. Columnas de versión e identidad lógica del análisis
-- ----------------------------------------------------------------------------
ALTER TABLE public.customer_sentiment_analyses
  ADD COLUMN IF NOT EXISTS sanitizer_version text NOT NULL DEFAULT '1.0';

ALTER TABLE public.customer_sentiment_analyses
  DROP CONSTRAINT IF EXISTS customer_sentiment_analyses_version_unique;

ALTER TABLE public.customer_sentiment_analyses
  ADD CONSTRAINT customer_sentiment_analyses_version_unique
  UNIQUE (interaction_id, content_hash, prompt_version, schema_version, sanitizer_version);

ALTER TABLE public.customer_interaction_jobs
  ADD COLUMN IF NOT EXISTS prompt_version text NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS schema_version text NOT NULL DEFAULT '1.0',
  ADD COLUMN IF NOT EXISTS sanitizer_version text NOT NULL DEFAULT '1.0';

-- ----------------------------------------------------------------------------
-- 3. Registro idempotente versionado de interacciones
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
  v_status text;
  v_eligible boolean := p_speaker_role IN ('customer', 'agent');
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

  SELECT * INTO v_prompt_version, v_schema_version, v_sanitizer_version
  FROM public.customer_experience_processing_versions();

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
            prompt_version <> v_prompt_version
            OR schema_version <> v_schema_version
            OR sanitizer_version <> v_sanitizer_version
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
-- 4. Guardado transaccional con sanitizer_version en la clave única
-- ----------------------------------------------------------------------------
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
  v_prompt_version text;
  v_schema_version text;
  v_sanitizer_version text;
  v_target_prompt text;
  v_target_schema text;
  v_target_sanitizer text;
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

  SELECT * INTO v_target_prompt, v_target_schema, v_target_sanitizer
  FROM public.customer_experience_processing_versions();

  v_prompt_version := COALESCE(NULLIF(p_analysis->>'prompt_version', ''), v_target_prompt, '1.0');
  v_schema_version := COALESCE(NULLIF(p_analysis->>'schema_version', ''), v_target_schema, '1.0');
  v_sanitizer_version := COALESCE(NULLIF(p_analysis->>'sanitizer_version', ''), v_target_sanitizer, '1.0');

  INSERT INTO public.customer_sentiment_analyses (
    interaction_id, ticket_id, speaker_role, sentiment, sentiment_score,
    frustration_level, urgency_level, experience_risk, intent, customer_effort,
    clarity_score, empathy_score, professionalism_score, resolution_orientation_score,
    next_steps_clarity_score, follow_up_commitment, solution_perception,
    topics, evidence, recommendation, confidence, insufficient_evidence,
    provider, model, prompt_version, schema_version, sanitizer_version, content_hash,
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
    v_prompt_version,
    v_schema_version,
    v_sanitizer_version,
    v_interaction.content_hash,
    NULLIF(p_analysis->>'tokens_prompt', '')::integer,
    NULLIF(p_analysis->>'tokens_completion', '')::integer,
    NULLIF(p_analysis->>'tokens_total', '')::integer,
    NULLIF(p_analysis->>'latency_ms', '')::integer,
    now()
  )
  ON CONFLICT (interaction_id, content_hash, prompt_version, schema_version, sanitizer_version)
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
      prompt_version = v_prompt_version,
      schema_version = v_schema_version,
      sanitizer_version = v_sanitizer_version,
      completed_at = now(),
      locked_at = NULL,
      locked_by = NULL,
      last_error = NULL,
      updated_at = now()
  WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'ok', true,
    'analysis_id', v_analysis_id,
    'alerts_inserted', v_inserted_alerts,
    'sanitizer_version', v_sanitizer_version
  );
END;
$$;

REVOKE ALL ON FUNCTION public.completar_customer_interaction_job(uuid, jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.completar_customer_interaction_job(uuid, jsonb, jsonb)
  TO service_role;

-- ----------------------------------------------------------------------------
-- 5. Backfill manual versionado (no reactiva dead_letter automáticamente)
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

-- ----------------------------------------------------------------------------
-- 6. Identificación de análisis obsoletos (solo staff admin/owner)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.customer_experience_analyses_obsoletas(
  p_limite integer DEFAULT 200
)
RETURNS TABLE (
  analysis_id uuid,
  interaction_id uuid,
  content_hash text,
  prompt_version text,
  schema_version text,
  sanitizer_version text,
  analyzed_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH versions AS (
    SELECT prompt_version, schema_version, sanitizer_version
    FROM public.customer_experience_processing_versions()
  ),
  latest AS (
    SELECT DISTINCT ON (sa.interaction_id, sa.content_hash)
      sa.id,
      sa.interaction_id,
      sa.content_hash,
      sa.prompt_version,
      sa.schema_version,
      sa.sanitizer_version,
      sa.analyzed_at
    FROM public.customer_sentiment_analyses sa
    ORDER BY sa.interaction_id, sa.content_hash, sa.analyzed_at DESC, sa.created_at DESC
  )
  SELECT latest.id, latest.interaction_id, latest.content_hash,
         latest.prompt_version, latest.schema_version, latest.sanitizer_version,
         latest.analyzed_at
  FROM latest
  CROSS JOIN versions v
  WHERE (
      latest.prompt_version <> v.prompt_version
      OR latest.schema_version <> v.schema_version
      OR latest.sanitizer_version <> v.sanitizer_version
    )
    AND (
      (auth.uid() IS NOT NULL AND public.is_admin())
      OR auth.uid() IS NULL
    )
  ORDER BY latest.analyzed_at ASC
  LIMIT LEAST(GREATEST(COALESCE(p_limite, 200), 1), 2000);
$$;

REVOKE ALL ON FUNCTION public.customer_experience_analyses_obsoletas(integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_experience_analyses_obsoletas(integer)
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 7. Reprocesamiento histórico controlado (solo admin/owner o service_role)
--    * p_solo_obsoletos = true: solo interacciones sin análisis vigente.
--    * p_incluir_dead_letter = false por defecto: nunca reactiva dead_letter
--      automáticamente; debe pedirse de forma explícita.
--    * No borra análisis anteriores; crea una nueva versión del análisis.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reprocesar_customer_experience(
  p_limite integer DEFAULT 200,
  p_solo_obsoletos boolean DEFAULT true,
  p_incluir_dead_letter boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_limit integer := LEAST(GREATEST(COALESCE(p_limite, 200), 1), 2000);
  v_prompt_version text;
  v_schema_version text;
  v_sanitizer_version text;
  v_fila record;
  v_reencolados integer := 0;
  v_dead_letter_rehabilitados integer := 0;
  v_obsoletos integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado: se requiere rol admin u owner' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_prompt_version, v_schema_version, v_sanitizer_version
  FROM public.customer_experience_processing_versions();

  FOR v_fila IN
    SELECT i.id, i.content_hash, i.processing_status,
           EXISTS (
             SELECT 1 FROM public.customer_sentiment_analyses sa
             WHERE sa.interaction_id = i.id
               AND sa.content_hash = i.content_hash
               AND sa.prompt_version = v_prompt_version
               AND sa.schema_version = v_schema_version
               AND sa.sanitizer_version = v_sanitizer_version
           ) AS tiene_vigente
    FROM public.customer_interactions i
    WHERE i.speaker_role IN ('customer', 'agent')
      AND i.processing_status IN ('pending', 'completed', 'error', 'dead_letter', 'skipped')
      AND (
        COALESCE(p_incluir_dead_letter, false)
        OR i.processing_status <> 'dead_letter'
      )
    ORDER BY i.updated_at ASC
    LIMIT v_limit
  LOOP
    IF COALESCE(p_solo_obsoletos, true) AND v_fila.tiene_vigente AND v_fila.processing_status <> 'dead_letter' THEN
      CONTINUE;
    END IF;
    IF NOT v_fila.tiene_vigente THEN
      v_obsoletos := v_obsoletos + 1;
    END IF;
    IF v_fila.processing_status = 'dead_letter' THEN
      v_dead_letter_rehabilitados := v_dead_letter_rehabilitados + 1;
    END IF;

    INSERT INTO public.customer_interaction_jobs (
      interaction_id, content_hash, prompt_version, schema_version, sanitizer_version,
      status, available_at, attempts, locked_at, locked_by, last_error, completed_at
    ) VALUES (
      v_fila.id, v_fila.content_hash, v_prompt_version, v_schema_version, v_sanitizer_version,
      'pending', now(), 0, NULL, NULL, NULL, NULL
    )
    ON CONFLICT (interaction_id, content_hash) DO UPDATE SET
      prompt_version = EXCLUDED.prompt_version,
      schema_version = EXCLUDED.schema_version,
      sanitizer_version = EXCLUDED.sanitizer_version,
      status = 'pending',
      available_at = now(),
      attempts = 0,
      locked_at = NULL,
      locked_by = NULL,
      last_error = NULL,
      completed_at = NULL,
      updated_at = now();

    UPDATE public.customer_interactions
    SET processing_status = 'pending',
        last_error = NULL,
        updated_at = now()
    WHERE id = v_fila.id;

    v_reencolados := v_reencolados + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'reencolados', v_reencolados,
    'obsoletos_detectados', v_obsoletos,
    'dead_letter_rehabilitados', v_dead_letter_rehabilitados,
    'versions', jsonb_build_object(
      'prompt_version', v_prompt_version,
      'schema_version', v_schema_version,
      'sanitizer_version', v_sanitizer_version
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reprocesar_customer_experience(integer, boolean, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reprocesar_customer_experience(integer, boolean, boolean)
  TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 8. Verificación de privilegios (defensa en profundidad)
-- ----------------------------------------------------------------------------
-- Las funciones internas siguen siendo ejecutables solo por sus dueños,
-- triggers y service_role; se reafirma el REVOKE de las RPCs reemplazadas.
REVOKE ALL ON FUNCTION public.registrar_customer_interaction(
  uuid, text, uuid, text, text, text, uuid, timestamptz, text
) FROM PUBLIC, anon, authenticated;

-- Fin de la migración local (no ejecutada en Fase 2.2).

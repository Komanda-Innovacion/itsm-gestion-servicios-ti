-- ============================================================================
-- Komanda Intelligence Dashboard — Fase 2.2 / correcciones Fase 2.4
-- Versionado del sanitizador, idempotencia y reprocesamiento controlado
-- ============================================================================
--
-- ARCHIVO LOCAL: NO EJECUTADO en esta fase. Requiere aplicación controlada
-- (staging primero, con respaldo y autorización explícita) mediante
-- `supabase db push --dry-run`/`db push --project-ref <staging>`.
--
-- OBJETIVO (P21-03 / H-23-01, H-23-05, H-23-06, H-23-07):
--   1. Persistir `sanitizer_version` en análisis y trabajos.
--   2. Incluir `sanitizer_version` en la identidad única del análisis.
--   3. No reutilizar análisis de versiones anteriores al registrar/reprocesar.
--   4. No certificar como '2.0' un análisis cuyo payload no declara versión:
--      la ausencia de `sanitizer_version` se registra como versión legacy
--      '1.0' (procesador anterior a Fase 2.2), nunca como la versión objetivo.
--   5. Mantener las alertas activas asociadas al análisis vigente: al
--      reprocesar se actualizan evidencia/recomendación con trazabilidad en
--      `customer_experience_alert_events`; las alertas que dejan de estar
--      justificadas se resuelven automáticamente sin borrar historial.
--   6. Reprocesamiento administrativo seguro ante concurrencia: bloqueo de
--      filas con `FOR UPDATE SKIP LOCKED`, sin tocar trabajos `processing` ni
--      reiniciar `attempts` de trabajos en curso.
--   7. No reactivar automáticamente trabajos `dead_letter` (en especial los
--      excluidos por privacidad): solo una acción administrativa explícita
--      con `p_incluir_dead_letter = true` puede reencolarlos.
--
-- TRANSICIÓN DE VERSIONES (orden seguro documentado en deployment.md):
--   * Pausar IA (`configurar_procesamiento_experiencia(false)`) o desplegar
--     primero las Edge Functions nuevas (que envían `sanitizer_version='2.0'`)
--     antes de aplicar esta migración. Si se aplica esta migración con la
--     Edge Function antigua aún activa, sus payloads sin versión se guardan
--     como '1.0' y se marcan obsoletos/reprocesables; nunca como '2.0'.
--   * Un análisis con `sanitizer_version='1.0'` (o versión distinta de la
--     objetivo) no es vigente para '2.0' y lo detectan
--     `customer_experience_analyses_obsoletas`/`reprocesar_customer_experience`.
--
-- IMPACTO Y BLOQUEO:
--   * Agrega columnas con DEFAULT '1.0' (sin reescribir datos históricos;
--     los análisis/trabajos previos quedan como versión legacy '1.0').
--   * Reemplaza la restricción única de `customer_sentiment_analyses`
--     (DROP/ADD CONSTRAINT). Requiere ventana controlada: la operación toma
--     bloqueo fuerte sobre la tabla y valida el índice único. Revisar
--     duración con volumen representativo en staging antes de producción.
--   * La restricción única crea el índice único nuevo; no se crean índices
--     adicionales innecesarios sobre columnas de versión.
--   * Reemplaza funciones RPC existentes (`registrar_customer_interaction`,
--     `completar_customer_interaction_job`, `encolar_interacciones_historicas`)
--     y agrega tres funciones administrativas/internas nuevas.
--   * No elimina ni modifica el contenido original de tickets/comentarios ni
--     tablas de análisis existentes. No crea tablas de correspondencia.
--   * Termina con NOTIFY pgrst para recargar la caché de esquema de PostgREST.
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
  -- Función interna (solo owner postgres, triggers y funciones SECURITY
  -- DEFINER). No se expone por PostgREST: el EXECUTE está revocado de
  -- PUBLIC/anon/authenticated y no se concede a service_role.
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
  v_updated_alerts integer := 0;
  v_obsolete_alerts integer := 0;
  v_alert_id uuid;
  v_severity text;
  v_dedupe text;
  v_alert_type text;
  v_prompt_version text;
  v_schema_version text;
  v_sanitizer_version text;
  v_existente public.customer_experience_alerts%ROWTYPE;
  v_old_analysis_id uuid;
  v_old_prompt_version text;
  v_old_schema_version text;
  v_old_sanitizer_version text;
  v_new_severity text;
  v_new_title text;
  v_new_description text;
  v_new_evidence jsonb;
  v_new_recommendation text;
  v_tipos_vigentes text[] := '{}'::text[];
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

  -- Integridad de versionado (H-23-01):
  --   * Si el payload no declara `sanitizer_version` (Edge Function anterior a
  --     Fase 2.2), se registra como versión legacy '1.0'. Nunca se certifica la
  --     versión objetivo '2.0' que ese procesador no utilizó.
  --   * El fallback de prompt/esquema usa la versión del propio trabajo o
  --     '1.0', no la versión objetivo.
  v_prompt_version := COALESCE(
    NULLIF(btrim(p_analysis->>'prompt_version'), ''),
    NULLIF(btrim(v_job.prompt_version), ''),
    '1.0'
  );
  v_schema_version := COALESCE(
    NULLIF(btrim(p_analysis->>'schema_version'), ''),
    NULLIF(btrim(v_job.schema_version), ''),
    '1.0'
  );
  v_sanitizer_version := COALESCE(
    NULLIF(btrim(p_analysis->>'sanitizer_version'), ''),
    '1.0'
  );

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

  -- Alertas (H-23-05): una alerta activa por interacción + tipo. Al
  -- reprocesar con una nueva versión se actualiza la alerta activa (análisis,
  -- evidencia, recomendación, severidad) sin crear duplicados, dejando
  -- trazabilidad en `customer_experience_alert_events`. Las alertas activas
  -- que el análisis vigente ya no justifica se resuelven automáticamente.
  FOR v_alert IN SELECT * FROM jsonb_array_elements(COALESCE(p_alerts, '[]'::jsonb))
  LOOP
    v_alert_type := COALESCE(NULLIF(v_alert->>'alert_type', ''), 'experience_risk');
    v_tipos_vigentes := array_append(v_tipos_vigentes, v_alert_type);
    v_severity := COALESCE(v_alert->>'severity', 'medium');
    v_dedupe := COALESCE(
      NULLIF(v_alert->>'dedupe_key', ''),
      'interaction:' || v_interaction.id::text || ':' || v_alert_type
    );
    v_alert_id := NULL;

    SELECT * INTO v_existente
    FROM public.customer_experience_alerts a
    WHERE a.interaction_id = v_interaction.id
      AND a.alert_type = v_alert_type
      AND a.status IN ('new', 'acknowledged', 'in_progress')
    ORDER BY a.created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF v_existente.id IS NOT NULL THEN
      v_old_analysis_id := v_existente.analysis_id;
      SELECT sa.prompt_version, sa.schema_version, sa.sanitizer_version
      INTO v_old_prompt_version, v_old_schema_version, v_old_sanitizer_version
      FROM public.customer_sentiment_analyses sa
      WHERE sa.id = v_old_analysis_id;

      v_new_severity := v_severity;
      v_new_title := COALESCE(NULLIF(v_alert->>'title', ''), 'Alerta de experiencia');
      v_new_description := COALESCE(
        NULLIF(v_alert->>'description', ''),
        'Revisar la interacción analizada.'
      );
      v_new_evidence := COALESCE(v_alert->'evidence', p_analysis->'evidence', '[]'::jsonb);
      v_new_recommendation := NULLIF(btrim(v_alert->>'recommendation'), '');

      -- H-25-01: un reintento idéntico no es un cambio efectivo. Se comparan
      -- todos los campos relevantes de forma NULL-safe; si nada cambió no se
      -- ejecuta UPDATE (updated_at estable), no se inserta evento y no se
      -- incrementa alerts_updated.
      IF v_existente.analysis_id IS NOT DISTINCT FROM v_analysis_id
         AND v_existente.severity IS NOT DISTINCT FROM v_new_severity
         AND v_existente.title IS NOT DISTINCT FROM v_new_title
         AND v_existente.description IS NOT DISTINCT FROM v_new_description
         AND v_existente.evidence IS NOT DISTINCT FROM v_new_evidence
         AND v_existente.recommendation IS NOT DISTINCT FROM v_new_recommendation THEN
        CONTINUE;
      END IF;

      UPDATE public.customer_experience_alerts
      SET analysis_id = v_analysis_id,
          severity = v_new_severity,
          title = v_new_title,
          description = v_new_description,
          evidence = v_new_evidence,
          recommendation = v_new_recommendation,
          updated_at = now()
      WHERE id = v_existente.id;

      INSERT INTO public.customer_experience_alert_events (
        alert_id, actor_id, action, note, metadata
      ) VALUES (
        v_existente.id,
        auth.uid(),
        'updated',
        'Alerta actualizada al análisis vigente',
        jsonb_build_object(
          'motivo', CASE
            WHEN v_old_analysis_id IS DISTINCT FROM v_analysis_id
              THEN 'reprocesamiento_version'
            ELSE 'actualizacion_mismo_analisis'
          END,
          'analysis_id_anterior', v_old_analysis_id,
          'analysis_id_nuevo', v_analysis_id,
          'prompt_version_anterior', v_old_prompt_version,
          'schema_version_anterior', v_old_schema_version,
          'sanitizer_version_anterior', v_old_sanitizer_version,
          'prompt_version_nueva', v_prompt_version,
          'schema_version_nueva', v_schema_version,
          'sanitizer_version_nueva', v_sanitizer_version
        )
      );
      v_updated_alerts := v_updated_alerts + 1;
    ELSE
      -- Si existe una alerta histórica cerrada para esta interacción/tipo y
      -- ya refleja el mismo análisis, no se duplica ni se reabre.
      SELECT * INTO v_existente
      FROM public.customer_experience_alerts a
      WHERE a.interaction_id = v_interaction.id
        AND a.alert_type = v_alert_type
        AND a.status IN ('resolved', 'dismissed')
      ORDER BY a.updated_at DESC, a.created_at DESC
      LIMIT 1
      FOR UPDATE;

      IF v_existente.id IS NOT NULL AND v_existente.analysis_id = v_analysis_id THEN
        CONTINUE;
      END IF;

      IF v_existente.id IS NOT NULL THEN
        -- Alerta histórica cerrada por revisión humana: se conserva y se crea
        -- una alerta activa nueva ligada al análisis vigente con clave única.
        v_dedupe := v_dedupe || ':analysis:' || v_analysis_id::text;
      END IF;

      INSERT INTO public.customer_experience_alerts (
        ticket_id, interaction_id, analysis_id, alert_type, severity, title,
        description, evidence, recommendation, dedupe_key
      ) VALUES (
        v_interaction.ticket_id,
        v_interaction.id,
        v_analysis_id,
        v_alert_type,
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
    END IF;
  END LOOP;

  -- Alertas activas de esta interacción que el análisis vigente ya no
  -- justifica: se resuelven automáticamente conservando alerta y eventos.
  FOR v_existente IN
    SELECT a.*
    FROM public.customer_experience_alerts a
    WHERE a.interaction_id = v_interaction.id
      AND a.status IN ('new', 'acknowledged', 'in_progress')
      AND NOT (a.alert_type = ANY (v_tipos_vigentes))
    FOR UPDATE
  LOOP
    v_old_analysis_id := v_existente.analysis_id;
    SELECT sa.prompt_version, sa.schema_version, sa.sanitizer_version
    INTO v_old_prompt_version, v_old_schema_version, v_old_sanitizer_version
    FROM public.customer_sentiment_analyses sa
    WHERE sa.id = v_old_analysis_id;

    UPDATE public.customer_experience_alerts
    SET status = 'resolved',
        resolved_at = now(),
        updated_at = now()
    WHERE id = v_existente.id;

    INSERT INTO public.customer_experience_alert_events (
      alert_id, actor_id, action, from_status, to_status, note, metadata
    ) VALUES (
      v_existente.id,
      auth.uid(),
      'updated',
      v_existente.status,
      'resolved',
      'Alerta cerrada automáticamente: el análisis vigente ya no la justifica',
      jsonb_build_object(
        'motivo', 'alerta_obsoleta_por_reprocesamiento',
        'analysis_id_anterior', v_old_analysis_id,
        'analysis_id_nuevo', v_analysis_id,
        'sanitizer_version_anterior', v_old_sanitizer_version,
        'sanitizer_version_nueva', v_sanitizer_version
      )
    );
    v_obsolete_alerts := v_obsolete_alerts + 1;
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
    'alerts_updated', v_updated_alerts,
    'alerts_obsolete', v_obsolete_alerts,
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
      latest.prompt_version IS DISTINCT FROM v.prompt_version
      OR latest.schema_version IS DISTINCT FROM v.schema_version
      OR latest.sanitizer_version IS DISTINCT FROM v.sanitizer_version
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
--    * Concurrencia (H-23-06): se bloquea primero el trabajo con
--      `FOR UPDATE SKIP LOCKED` (mismo orden que `completar`/`fallar`), se
--      omite cualquier trabajo/interacción en `processing` y nunca se reinician
--      `attempts`/locks de un trabajo reclamado por un worker. Dos reprocesos
--      simultáneos se excluyen entre sí; un trabajo `pending` conserva sus
--      intentos.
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
  v_job_id uuid;
  v_job_status text;
  v_interaction_status text;
  v_tiene_vigente boolean;
  v_reencolados integer := 0;
  v_dead_letter_rehabilitados integer := 0;
  v_obsoletos integer := 0;
  v_omitidos_ocupados integer := 0;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'No autorizado: se requiere rol admin u owner' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_prompt_version, v_schema_version, v_sanitizer_version
  FROM public.customer_experience_processing_versions();

  FOR v_fila IN
    SELECT i.id, i.content_hash
    FROM public.customer_interactions i
    LEFT JOIN public.customer_interaction_jobs j
      ON j.interaction_id = i.id
     AND j.content_hash = i.content_hash
    WHERE i.speaker_role IN ('customer', 'agent')
      AND i.processing_status IN ('pending', 'completed', 'error', 'dead_letter', 'skipped')
      AND (
        COALESCE(p_incluir_dead_letter, false)
        OR i.processing_status <> 'dead_letter'
      )
      AND (j.id IS NULL OR j.status <> 'processing')
    ORDER BY i.updated_at ASC
    LIMIT v_limit
  LOOP
    v_job_id := NULL;
    v_job_status := NULL;

    -- 1) Bloquear primero el trabajo (si existe) con SKIP LOCKED. Un trabajo
    --    en `processing` nunca se toca, aunque haya sido reclamado justo
    --    después de la lectura inicial.
    SELECT j.id, j.status
    INTO v_job_id, v_job_status
    FROM public.customer_interaction_jobs j
    WHERE j.interaction_id = v_fila.id
      AND j.content_hash = v_fila.content_hash
    FOR UPDATE SKIP LOCKED;

    IF NOT FOUND THEN
      -- Distinguir "no existe trabajo" de "existe pero está bloqueado".
      IF EXISTS (
        SELECT 1 FROM public.customer_interaction_jobs j
        WHERE j.interaction_id = v_fila.id
          AND j.content_hash = v_fila.content_hash
      ) THEN
        v_omitidos_ocupados := v_omitidos_ocupados + 1;
        CONTINUE;
      END IF;

      -- Sin trabajo: bloquear la interacción para evitar carrera con otro
      -- reproceso/registro que la modifique al mismo tiempo.
      SELECT i.processing_status INTO v_interaction_status
      FROM public.customer_interactions i
      WHERE i.id = v_fila.id
      FOR UPDATE SKIP LOCKED;
      IF NOT FOUND THEN
        v_omitidos_ocupados := v_omitidos_ocupados + 1;
        CONTINUE;
      END IF;
    ELSE
      IF v_job_status = 'processing' THEN
        v_omitidos_ocupados := v_omitidos_ocupados + 1;
        CONTINUE;
      END IF;

      -- 2) Con el trabajo bloqueado, bloquear la interacción en el mismo
      --    orden que `completar`/`fallar`.
      SELECT i.processing_status INTO v_interaction_status
      FROM public.customer_interactions i
      WHERE i.id = v_fila.id
      FOR UPDATE;
      IF NOT FOUND THEN
        v_omitidos_ocupados := v_omitidos_ocupados + 1;
        CONTINUE;
      END IF;
    END IF;

    IF v_interaction_status = 'processing' THEN
      v_omitidos_ocupados := v_omitidos_ocupados + 1;
      CONTINUE;
    END IF;
    IF v_interaction_status = 'dead_letter' AND NOT COALESCE(p_incluir_dead_letter, false) THEN
      v_omitidos_ocupados := v_omitidos_ocupados + 1;
      CONTINUE;
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.customer_sentiment_analyses sa
      WHERE sa.interaction_id = v_fila.id
        AND sa.content_hash = v_fila.content_hash
        AND sa.prompt_version = v_prompt_version
        AND sa.schema_version = v_schema_version
        AND sa.sanitizer_version = v_sanitizer_version
    ) INTO v_tiene_vigente;

    IF COALESCE(p_solo_obsoletos, true)
       AND v_tiene_vigente
       AND v_interaction_status <> 'dead_letter' THEN
      CONTINUE;
    END IF;

    IF NOT v_tiene_vigente THEN
      v_obsoletos := v_obsoletos + 1;
    END IF;
    IF v_interaction_status = 'dead_letter' THEN
      v_dead_letter_rehabilitados := v_dead_letter_rehabilitados + 1;
    END IF;

    IF v_job_id IS NOT NULL THEN
      IF v_job_status = 'pending' THEN
        -- Trabajo aún no reclamado: conservar attempts y solo actualizar
        -- versiones objetivo/disponibilidad.
        UPDATE public.customer_interaction_jobs
        SET prompt_version = v_prompt_version,
            schema_version = v_schema_version,
            sanitizer_version = v_sanitizer_version,
            available_at = now(),
            updated_at = now()
        WHERE id = v_job_id
          AND status = 'pending';
      ELSE
        -- completed/error/dead_letter reencolado explícitamente: reinicio de
        -- intentos permitido solo aquí y con el trabajo bloqueado.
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
        WHERE id = v_job_id
          AND status <> 'processing';
      END IF;
    ELSE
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
        attempts = CASE
          WHEN public.customer_interaction_jobs.status = 'pending'
            THEN public.customer_interaction_jobs.attempts
          ELSE 0
        END,
        locked_at = NULL,
        locked_by = NULL,
        last_error = NULL,
        completed_at = NULL,
        updated_at = now()
      WHERE public.customer_interaction_jobs.status <> 'processing'
      RETURNING id INTO v_job_id;

      IF v_job_id IS NULL THEN
        v_omitidos_ocupados := v_omitidos_ocupados + 1;
        CONTINUE;
      END IF;
    END IF;

    UPDATE public.customer_interactions
    SET processing_status = 'pending',
        last_error = NULL,
        updated_at = now()
    WHERE id = v_fila.id
      AND processing_status <> 'processing';

    v_reencolados := v_reencolados + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'reencolados', v_reencolados,
    'obsoletos_detectados', v_obsoletos,
    'dead_letter_rehabilitados', v_dead_letter_rehabilitados,
    'omitidos_ocupados', v_omitidos_ocupados,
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
-- Las funciones internas siguen siendo ejecutables solo por su dueño
-- (postgres) a través de triggers y funciones SECURITY DEFINER; service_role
-- no requiere ni recibe EXECUTE directo sobre `registrar_customer_interaction`
-- (ningún flujo Edge/PostgREST la invoca). Se reafirma el REVOKE.
REVOKE ALL ON FUNCTION public.registrar_customer_interaction(
  uuid, text, uuid, text, text, text, uuid, timestamptz, text
) FROM PUBLIC, anon, authenticated;

-- Recarga de la caché de esquema de PostgREST (H-23-07) tras agregar columnas,
-- restricción única y funciones RPC.
NOTIFY pgrst, 'reload schema';

-- Fin de la migración local (no ejecutada; pendiente de staging con
-- autorización explícita).

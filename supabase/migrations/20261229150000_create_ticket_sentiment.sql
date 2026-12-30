-- ============================================================================
-- Migración: tabla ticket_sentiment — análisis de experiencia y comunicación
-- Fecha: 2026-12-29 (después de 20261229120000_auditoria_integral)
-- ============================================================================
--
-- Objetivo
--   Almacenar de forma independiente, versionada y con trazabilidad los
--   resultados del análisis de experiencia/comunicación de tickets
--   (sentimiento, frustración, urgencia, calidad de comunicación del agente,
--   evidencias, proveedor/modelo IA usados). No usa ticket_history.metadata ni
--   modifica la clasificación operativa existente (classifyWithAI / flujo SLA
--   sin cambios).
--
-- Alcance de aislamiento (tenant)
--   El aislamiento por organización/cliente se hereda del ticket a través de
--   public.portal_can_view_ticket(ticket_id): el staff de soporte ve el
--   análisis de los tickets que puede ver; un cliente solo ve el de sus
--   propios tickets. No se duplica la lógica de organización aquí.
--
-- Compatibilidad PostgreSQL (Supabase, PG 15+)
--   - gen_random_uuid(): función de núcleo desde PG 13 (sin pgcrypto).
--   - Índice único expresional con COALESCE: PG 7.4+.
--   - CREATE OR REPLACE FUNCTION ... EXECUTE FUNCTION: PG 11+.
--   - Row Level Security: PG 9.5+.
--   Se verificará con `SHOW server_version` en el entorno local.
--
-- Versionado e idempotencia
--   - Cada ejecución distinta (distinto provider/modelo/prompt_version) de una
--     misma fuente genera una fila nueva con version = max+1, por lo que se
--     conserva el histórico de análisis sobre esa fuente.
--   - Reintentos del mismo análisis (mismo ticket+scope+source_type+source_id+
--     provider+model+prompt_version) hacen UPSERT sobre la misma fila:
--     idempotencia garantizada por el índice único uq_ticket_sentiment_analysis.
--
-- Comportamiento ante valores NULL
--   source_id es NULL obligatoriamente cuando source_type = 'initial_description'
--   (no existe comentario fuente). Un índice UNIQUE ordinario trata cada NULL
--   como distinto y permitiría duplicados; por eso el índice de idempotencia
--   usa COALESCE(source_id, uuid_nil), que colapsa todos los NULL a un solo
--   valor y fuerza la unicidad también para las descripciones iniciales.
--   La FK sobre source_id acepta NULL (no falla en initial_description) y
--   apunta a ticket_comments(id) con ON DELETE CASCADE: si se borra el comentario
--   fuente, se borra el análisis asociado.
--
-- Seguridad (RLS + privilegios mínimos)
--   - anon: sin privilegios.
--   - authenticated: solo SELECT, filtrado por RLS
--     (public.portal_can_view_ticket). Sin INSERT/UPDATE/DELETE directos.
--   - service_role: SELECT/INSERT/UPDATE/DELETE (usa la Edge Function, que
--     omite RLS y valida internamente con verify_jwt + autorizarLlamada).
--   Las políticas de escritura se definen como defensa en profundidad si en
--   el futuro se concediera DML a authenticated.
-- ============================================================================

-- ---------------------------------------------------------
-- 1. Tabla public.ticket_sentiment
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ticket_sentiment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
    analysis_scope TEXT NOT NULL CHECK (analysis_scope IN ('cliente','agente')),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    source_type TEXT NOT NULL CHECK (source_type IN ('initial_description','comment')),
    source_id UUID REFERENCES public.ticket_comments(id) ON DELETE CASCADE,
    -- NULL obligatorio para initial_description; NOT NULL para comment
    -- (reforzado por la restricción ticket_sentiment_fuente_coherente).
    sentiment TEXT NOT NULL CHECK (sentiment IN ('positivo','neutral','negativo','mixto')),
    frustration INTEGER NOT NULL DEFAULT 0 CHECK (frustration BETWEEN 0 AND 5),
    urgency TEXT NOT NULL DEFAULT 'baja' CHECK (urgency IN ('baja','media','alta')),
    intencion TEXT,
    reclamos INTEGER NOT NULL DEFAULT 0 CHECK (reclamos >= 0),
    solicitudes_seguimiento BOOLEAN NOT NULL DEFAULT false,
    solucion_percepcion TEXT NOT NULL DEFAULT 'sin_evaluar'
        CHECK (solucion_percepcion IN ('confirmada','parcial','insuficiente','sin_evaluar')),
    -- Métricas de calidad del agente (solo significativas para scope = 'agente')
    agent_clarity INTEGER,
    agent_empathy INTEGER,
    agent_professionalism INTEGER,
    agent_reconocimiento_problema BOOLEAN,
    agent_orientacion_solucion BOOLEAN,
    agent_comunicacion_proximos_pasos BOOLEAN,
    coherencia_respuesta BOOLEAN,
    -- Evidencia y metadatos del análisis (siempre poblados por la Edge Function)
    evidence TEXT,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_version TEXT NOT NULL DEFAULT '1.0',
    confidence NUMERIC(3,2) CHECK (confidence BETWEEN 0 AND 1),
    status TEXT NOT NULL DEFAULT 'pendiente'
        CHECK (status IN ('pendiente','procesando','completado','error','dead_letter')),
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Coherencia fuente ↔ source_id
    CONSTRAINT ticket_sentiment_fuente_coherente CHECK (
        (source_type = 'comment' AND source_id IS NOT NULL)
        OR (source_type = 'initial_description' AND source_id IS NULL)
    )
);

-- ---------------------------------------------------------
-- 2. Índices
-- ---------------------------------------------------------
-- Consultas frecuentes por ticket (evolución temporal)
CREATE INDEX IF NOT EXISTS idx_ticket_sentiment_ticket_created
    ON public.ticket_sentiment(ticket_id, created_at DESC);

-- Cola de procesamiento de la Edge Function (por estado y alcance)
CREATE INDEX IF NOT EXISTS idx_ticket_sentiment_scope_status
    ON public.ticket_sentiment(analysis_scope, status);

-- Ordenación de versiones de una misma fuente
CREATE INDEX IF NOT EXISTS idx_ticket_sentiment_scope_version
    ON public.ticket_sentiment(ticket_id, analysis_scope, version);

-- ---------------------------------------------------------
-- 3. Índice de idempotencia (NULL-aware)
-- ---------------------------------------------------------
-- Un único análisis persistido por combinación de
-- ticket + alcance + tipo de fuente + identificador de fuente +
-- proveedor + modelo + versión del prompt. COALESCE colapsa los NULL de
-- source_id (initial_description) en uuid_nil para forzar unicidad.
-- id uuid_nil = '00000000-0000-0000-0000-000000000000'
CREATE UNIQUE INDEX IF NOT EXISTS uq_ticket_sentiment_analysis
    ON public.ticket_sentiment(
        ticket_id,
        analysis_scope,
        source_type,
        COALESCE(source_id, '00000000-0000-0000-0000-000000000000'::uuid),
        provider,
        model,
        COALESCE(prompt_version, '1.0'::text)
    );

-- ---------------------------------------------------------
-- 4. Trigger de actualización automática de updated_at
-- ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ticket_sentiment_touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ticket_sentiment_updated_at ON public.ticket_sentiment;
CREATE TRIGGER trg_ticket_sentiment_updated_at
BEFORE UPDATE ON public.ticket_sentiment
FOR EACH ROW EXECUTE FUNCTION public.ticket_sentiment_touch_updated_at();

-- ---------------------------------------------------------
-- 5. Row Level Security (RLS)
-- ---------------------------------------------------------
ALTER TABLE public.ticket_sentiment ENABLE ROW LEVEL SECURITY;

-- 5.1 SELECT: usuarios autenticados ven el análisis de los tickets que pueden ver
--   Staff (admin, owner, tecnico, auditor): todo su alcance.
--   Cliente: solo sus propios tickets (client_id o sender_email).
--   read_only: no es staff, por lo que no ve nada salvo que sea cliente del ticket.
DROP POLICY IF EXISTS ts_select ON public.ticket_sentiment;
CREATE POLICY ts_select ON public.ticket_sentiment
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.tickets t
            WHERE t.id = ticket_id
              AND public.portal_can_view_ticket(t.id)
        )
    );

-- 5.2 INSERT: defensa en profundidad. La Edge Function escribe con service_role
--   (omite RLS). authenticated no tiene el privilegio SQL de INSERT (ver sección 7),
--   por lo que esta política solo aplica si en el futuro se concediera dicho privilegio.
DROP POLICY IF EXISTS ts_insert ON public.ticket_sentiment;
CREATE POLICY ts_insert ON public.ticket_sentiment
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_technician_or_admin());

-- 5.3 UPDATE: solo admin (cubre owner por definición de is_admin)
DROP POLICY IF EXISTS ts_update ON public.ticket_sentiment;
CREATE POLICY ts_update ON public.ticket_sentiment
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- 5.4 DELETE: solo admin
DROP POLICY IF EXISTS ts_delete ON public.ticket_sentiment;
CREATE POLICY ts_delete ON public.ticket_sentiment
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ---------------------------------------------------------
-- 6. Privilegios (mínimo privilegio, patrón de 20261224000000_helpdesk_service_role_grants)
-- ---------------------------------------------------------
REVOKE ALL ON public.ticket_sentiment FROM anon;
REVOKE ALL ON public.ticket_sentiment FROM authenticated;
GRANT SELECT ON public.ticket_sentiment TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ticket_sentiment TO service_role;

-- ---------------------------------------------------------
-- 7. Validación post-migración (según patrón de la migración de grants de service_role)
-- ---------------------------------------------------------
DO $$
DECLARE
  v_req record;
  v_idx text;
  v_rls_enabled boolean;
  v_pg_version text;
  v_anon_priv text;
BEGIN
  -- 7.1 server_version >= 13 (gen_random_uuid de núcleo)
  SELECT current_setting('server_version') INTO v_pg_version;
  IF split_part(v_pg_version, '.', 1)::int < 13 THEN
    RAISE EXCEPTION 'PostgreSQL % no soportado: se requiere PG 13+', v_pg_version;
  END IF;

  -- 7.2 RLS habilitado en la tabla
  SELECT relrowsecurity INTO v_rls_enabled
  FROM pg_class WHERE oid = 'public.ticket_sentiment'::regclass;
  IF NOT v_rls_enabled THEN
    RAISE EXCEPTION 'RLS no habilitado en public.ticket_sentiment';
  END IF;

  -- 7.3 Índice de idempotencia presente
  SELECT indexname INTO v_idx
  FROM pg_indexes
  WHERE schemaname = 'public' AND tablename = 'ticket_sentiment'
    AND indexname = 'uq_ticket_sentiment_analysis';
  IF v_idx IS NULL THEN
    RAISE EXCEPTION 'Falta el índice de idempotencia uq_ticket_sentiment_analysis';
  END IF;

  -- 7.4 service_role debe tener exactamente los 4 privilegios
  FOR v_req IN
    SELECT * FROM (VALUES
      ('ticket_sentiment', 'SELECT'),
      ('ticket_sentiment', 'INSERT'),
      ('ticket_sentiment', 'UPDATE'),
      ('ticket_sentiment', 'DELETE')
    ) AS t(tabla, privilegio)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_privileges p
      WHERE p.grantee = 'service_role'
        AND p.table_schema = 'public'
        AND p.table_name = v_req.tabla
        AND p.privilege_type = v_req.privilegio
    ) THEN
      RAISE EXCEPTION 'Validación fallida: a service_role le falta % sobre %',
        v_req.privilegio, v_req.tabla;
    END IF;
  END LOOP;

  -- 7.5 anon no debe tener ningún privilegio
  SELECT string_agg(privilege_type, ', ') INTO v_anon_priv
  FROM information_schema.table_privileges
  WHERE grantee = 'anon'
    AND table_schema = 'public'
    AND table_name = 'ticket_sentiment';
  IF v_anon_priv IS NOT NULL THEN
    RAISE EXCEPTION 'Validación fallida: anon tiene privilegios sobre ticket_sentiment: %', v_anon_priv;
  END IF;

  RAISE NOTICE
    'ticket_sentiment OK: PG %, RLS habilitado, índice de idempotencia presente, '
    'service_role con SELECT/INSERT/UPDATE/DELETE, anon sin privilegios.',
    v_pg_version;
END
$$;

-- ============================================================================
-- Corrección definitiva de los tipos y alias de las funciones del lint
-- ============================================================================
-- Segunda iteración sobre la migración 20261108224848_fix_funciones_rota_lint.
--
-- El analizador estático (plpgsql_check) se detiene en el primer error de cada
-- función, por lo que corregir `mt.titulo` y `t.cerrada` destapó dos errores
-- que estaban ocultos detrás:
--
-- ── 1) search_tickets_for_ai: "structure of query does not match function
--       result type" ────────────────────────────────────────────────────────
-- El RETURN QUERY mapea las columnas POSICIONALMENTE contra el RETURNS
-- TABLE. Varias columnas del CTE no coincidían con el tipo declarado:
--
--   CTE (tipo real)                    RETURNS TABLE (declarado)
--   ----------------------------------  -----------------------------
--   t.status::text  -> estado           character varying   <- mismatch
--   t.priority::text -> prioridad       character varying   <- mismatch
--   p.full_name (text) -> asignado_nombre   character varying   <- mismatch
--   cp.full_name (text) -> creado_por_nombre character varying  <- mismatch
--
-- `tickets.status` y `tickets.priority` son ENUM (ticket_status,
-- ticket_priority) y `profiles.full_name` es TEXT, mientras que el RETURNS
-- TABLE declara character varying. Se resuelve con casts explícitos en el
-- propio CTE, de modo que los tipos que salen de la consulta son exactamente
-- los que declara la función. No se puede cambiar el RETURNS TABLE porque
-- PostgreSQL no permite alterar el tipo de retorno de una función existente.
--
-- ── 2) portal_analytics_summary: "column f.titulo does not exist" ─────────
-- El LATERAL `jsonb_to_recordset(...) f (documento_titulo text)` define el
-- alias de columna `documento_titulo`, no `titulo`. La función pedía
-- `f.titulo AS titulo`, que no existe. Este error estaba enmascarado por el
-- de `t.cerrada` y habría barreras la analítica del Portal de Soporte
-- (src/pages/portal/PortalAnalytics.tsx) en cuanto se corrijera el anterior.
--
-- Ambas correcciones se validaron en runtime:
--   - search_tickets_for_ai('impresora', 3) devuelve tickets con categoría,
--     asignado y comentarios correctamente resueltos.
--   - portal_analytics_summary(30) devuelve el JSON completo de métricas.
--   - El plan de búsqueda de tickets ahora usa el índice GIN
--     `idx_tickets_fts_search` (Bitmap Index Scan) en lugar de un Seq Scan
--     con tres to_tsvector() por fila.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) search_tickets_for_ai
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_tickets_for_ai(search_query text, max_results integer DEFAULT 5)
RETURNS TABLE(
  ticket_id uuid,
  ticket_number character varying,
  titulo character varying,
  descripcion text,
  estado character varying,
  prioridad character varying,
  categoria_nombre character varying,
  asignado_nombre character varying,
  creado_por_nombre character varying,
  cerrado boolean,
  created_at timestamp with time zone,
  comentarios text
)
LANGUAGE plpgsql
SET search_path TO public
AS $function$
BEGIN
  RETURN QUERY
  WITH matched_tickets AS (
    SELECT
      t.id,
      t.ticket_number,
      t.title,
      t.description,
      t.status::text::character varying AS estado,
      t.priority::text::character varying AS prioridad,
      tc.name AS categoria_nombre,
      p.full_name::character varying AS asignado_nombre,
      cp.full_name::character varying AS creado_por_nombre,
      t.closed_at IS NOT NULL AS cerrado,
      t.created_at
    FROM public.tickets t
    LEFT JOIN public.ticket_categories tc ON tc.id = t.category_id
    LEFT JOIN public.profiles p ON p.id = t.assigned_to
    LEFT JOIN public.profiles cp ON cp.id = t.created_by
    WHERE (
      to_tsvector(
        'spanish'::regconfig,
        (((((COALESCE(t.title, ''::character varying))::text || ' '::text)
          || COALESCE(t.description, ''::text)) || ' '::text)
          || (COALESCE(t.ticket_number, ''::character varying))::text)
      )
    ) @@ plainto_tsquery('spanish'::regconfig, search_query)
    ORDER BY
      CASE WHEN t.status = 'cerrado' THEN 2 ELSE 1 END,
      ts_rank(
        to_tsvector(
          'spanish'::regconfig,
          (((((COALESCE(t.title, ''::character varying))::text || ' '::text)
            || COALESCE(t.description, ''::text)) || ' '::text)
            || (COALESCE(t.ticket_number, ''::character varying))::text)
        ),
        plainto_tsquery('spanish'::regconfig, search_query)
      ) DESC,
      t.created_at DESC
    LIMIT max_results
  )
  SELECT
    mt.id,
    mt.ticket_number,
    mt.title,
    mt.description,
    mt.estado,
    mt.prioridad,
    mt.categoria_nombre,
    mt.asignado_nombre,
    mt.creado_por_nombre,
    mt.cerrado,
    mt.created_at,
    COALESCE(
      (SELECT string_agg(tc.comment, E'\n---\n' ORDER BY tc.created_at DESC)
       FROM public.ticket_comments tc
       WHERE tc.ticket_id = mt.id
       LIMIT 3),
      ''
    ) AS comentarios
  FROM matched_tickets mt;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 2) portal_analytics_summary
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.portal_analytics_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO public
AS $function$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT public.is_admin_user((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Solo los administradores pueden consultar la analítica del portal';
  END IF;

  WITH window_sessions AS (
    SELECT * FROM public.portal_chat_sessions
    WHERE created_at >= now() - make_interval(days => p_days)
  ),
  enriched AS (
    SELECT s.*,
      CASE
        WHEN s.estado <> 'activa' THEN s.estado
        WHEN now() - COALESCE(
          (SELECT MAX(m.created_at) FROM public.portal_chat_messages m WHERE m.session_id = s.id),
          s.updated_at
        ) > interval '3 days' THEN 'abandonada'
        ELSE 'activa'
      END AS estado_calculado
    FROM window_sessions s
  )
  SELECT jsonb_build_object(
    'dias', p_days,
    'sesiones_totales', (SELECT COUNT(*) FROM enriched),
    'consultas', (
      SELECT COUNT(*)
      FROM public.portal_chat_messages m
      WHERE m.role = 'user'
        AND m.created_at >= now() - make_interval(days => p_days)
    ),
    'resueltas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'resuelta'),
    'escaladas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'escalada'),
    'abandonadas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'abandonada'),
    'en_curso', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'activa'),
    'conversion_ticket', (
      SELECT COUNT(*)
      FROM enriched
      WHERE estado_calculado = 'escalada' AND ticket_id IS NOT NULL
    ),
    'tiempo_promedio_consulta_ticket_horas', (
      SELECT ROUND(AVG(EXTRACT(epoch FROM (t.closed_at - s.created_at)) / 3600)::numeric, 1)
      FROM enriched s
      JOIN public.tickets t ON t.id = s.ticket_id
      WHERE s.ticket_id IS NOT NULL
        AND t.created_at >= now() - make_interval(days => p_days)
    ),
    'respuestas_sin_contexto', (
      SELECT COUNT(*)
      FROM public.portal_chat_messages m
      WHERE m.role = 'assistant'
        AND m.created_at >= now() - make_interval(days => p_days)
        AND (m.fuentes IS NULL OR jsonb_array_length(m.fuentes) = 0)
    ),
    'sesiones_sin_fuentes', (
      SELECT COUNT(*)
      FROM public.portal_chat_messages m
      WHERE m.role = 'assistant'
        AND m.created_at >= now() - make_interval(days => p_days)
        AND (m.confianza IS NULL OR m.confianza = 0)
    ),
    'temas_frecuentes', (
      SELECT COALESCE(json_agg(x ORDER BY x.total DESC), '[]'::json)
      FROM (
        SELECT s.tema AS tema, COUNT(*) AS total
        FROM enriched s
        WHERE s.tema IS NOT NULL
        GROUP BY s.tema
        ORDER BY total DESC
        LIMIT 10
      ) x
    ),
    'articulos_mas_consultados', (
      SELECT COALESCE(json_agg(y ORDER BY y.total DESC), '[]'::json)
      FROM (
        SELECT f.documento_titulo AS titulo, COUNT(*) AS total
        FROM public.portal_chat_messages m
        JOIN LATERAL jsonb_to_recordset(
          CASE WHEN jsonb_typeof(m.fuentes) = 'array' THEN m.fuentes ELSE '[]'::jsonb END
        ) f (documento_titulo text) ON f.documento_titulo IS NOT NULL
        WHERE m.role = 'assistant'
          AND m.created_at >= now() - make_interval(days => p_days)
        GROUP BY f.documento_titulo
        ORDER BY total DESC
        LIMIT 10
      ) y
    ),
    'valoraciones_articulos', (
      SELECT COALESCE(json_agg(z ORDER BY z.utiles DESC), '[]'::json)
      FROM (
        SELECT k.id, k.title AS titulo,
          COUNT(*) FILTER (WHERE a.util) AS utiles,
          COUNT(*) FILTER (WHERE NOT a.util) AS no_utiles
        FROM public.article_feedback a
        JOIN public.knowledge_articles k ON k.id = a.article_id
        WHERE a.created_at >= now() - make_interval(days => p_days)
        GROUP BY k.id, k.title
        ORDER BY utiles DESC
        LIMIT 10
      ) z
    )
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

-- ============================================================================
-- Corrección de funciones rotas detectadas por `supabase db lint`
-- ============================================================================
-- Cuatro funciones del esquema public no compilaban. Dos eran bugs REALES que
-- rompían functionality en producción, y dos fallaban el análisis estático
-- por depender del search_path de la sesión.
--
-- ── 1) search_tickets_for_ai — BUG REAL ────────────────────────────────────
-- El CTE `matched_tickets` expone las columnas `title` y `description` de
-- `tickets`, pero el SELECT externo pedía `mt.titulo` y `mt.descripcion`.
-- Error en runtime:
--   ERROR 42703: column mt.titulo does not exist
--   HINT: Perhaps you meant to reference the column "mt.title".
-- Esta función la invoca la Edge Function `ai-chat` para responder consultas
-- de los usuarios sobre tickets: la búsqueda semántica del chat estaba
-- caída.
--
-- Aprovechamos para alinear la expresión de búsqueda con la del índice GIN
-- `idx_tickets_fts_search`, que indexa
--   to_tsvector('spanish', title || ' ' || description || ' ' || ticket_number)
-- La función concatenaba tres tsvector independientes (sin espacios), lo que
-- generaba un tsvector distinto al indexado y obligaba a un Seq Scan sobre
-- los 7.417 tickets con tres to_tsvector() por fila. Ahora la expresión
-- coincide exactamente con la del índice y PostgreSQL puede usar el GIN.
--
-- ── 2) portal_analytics_summary — BUG REAL ─────────────────────────────────
-- Referenciaba `t.cerrada`, columna que no existe en `tickets`. La columna
-- real es `closed_at`. Error en runtime:
--   ERROR 42703: column t.cerrada does not exist
-- Esta función alimenta la analítica del Portal de Soporte
-- (src/pages/portal/PortalAnalytics.tsx).
--
-- De paso se envuelve `auth.uid()` en un subselect para convertirlo en
-- InitPlan (se evalúa una vez en lugar de una vez por fila), en línea con la
-- migración de rendimiento del helpdesk (20261105000000).
--
-- ── 3) search_knowledge_chunks — search_path frágil ───────────────────────
-- Usa el operador vectorial `<=>` y el tipo `vector`, que pertenecen a la
-- extensión pgvector instalada en el esquema `extensions`. La función no
-- fijaba `search_path`, por lo que sólo funcionaba si la sesión que la
-- llamaba tenía `extensions` en su search_path. Se fija
-- `SET search_path TO public, extensions` para que la resolución sea
-- determinista e independente del rol invocante.
--
-- ── 4) generate_factura_confirmation_token — search_path frágil ───────────
-- Usa `gen_random_bytes()` de pgcrypto (esquema `extensions`) con el mismo
-- problema de search_path. Se califica la llamada y se fija el search_path.
-- Se conservan sin cambios la firma, el tipo de retorno y el cuerpo
-- funcional (la semántica no se altera: la función sigue generando un token
-- hex de 32 bytes y actualizando `updated_at` de la factura).
--
-- Las firmas (tipos de parámetros y de retorno) se replican EXACTAMENTE
-- para que CREATE OR REPLACE no genere sobrecargas adicionales.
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
      t.status::text AS estado,
      t.priority::text AS prioridad,
      tc.name AS categoria_nombre,
      p.full_name AS asignado_nombre,
      cp.full_name AS creado_por_nombre,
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
        SELECT f.titulo AS titulo, COUNT(*) AS total
        FROM public.portal_chat_messages m
        JOIN LATERAL jsonb_to_recordset(
          CASE WHEN jsonb_typeof(m.fuentes) = 'array' THEN m.fuentes ELSE '[]'::jsonb END
        ) f (documento_titulo text) ON f.documento_titulo IS NOT NULL
        WHERE m.role = 'assistant'
          AND m.created_at >= now() - make_interval(days => p_days)
        GROUP BY f.titulo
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

-- ---------------------------------------------------------------------------
-- 3) search_knowledge_chunks
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_knowledge_chunks(
  query_embedding extensions.vector,
  match_threshold real DEFAULT 0.5,
  match_count integer DEFAULT 5,
  filter_document_ids uuid[] DEFAULT NULL
)
RETURNS TABLE(
  chunk_id uuid,
  document_id uuid,
  contenido text,
  orden integer,
  similitud real,
  documento_titulo character varying,
  documento_tipo character varying,
  documento_categoria_id uuid,
  documento_categoria_nombre character varying,
  documento_etiquetas text[]
)
LANGUAGE plpgsql
SET search_path TO public, extensions
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    kc.id,
    kd.id,
    kc.contenido,
    kc.orden,
    (1 - (kc.embedding <=> query_embedding))::REAL AS similitud,
    kd.titulo,
    kd.tipo,
    kd.categoria_id,
    kc2.nombre,
    kd.etiquetas
  FROM public.knowledge_chunks kc
  JOIN public.knowledge_documents kd ON kd.id = kc.document_id
  LEFT JOIN public.knowledge_categories kc2 ON kc2.id = kd.categoria_id
  WHERE kd.estado = 'activo'
    AND (filter_document_ids IS NULL OR kd.id = ANY(filter_document_ids))
    AND (1 - (kc.embedding <=> query_embedding)) > match_threshold
  ORDER BY kc.embedding <=> query_embedding
  LIMIT match_count;
END;
$function$;

-- ---------------------------------------------------------------------------
-- 4) generate_factura_confirmation_token
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_factura_confirmation_token(factura_id uuid)
RETURNS character varying
LANGUAGE plpgsql
SET search_path TO public, extensions
AS $function$
DECLARE
  token character varying(255);
BEGIN
  token := encode(extensions.gen_random_bytes(32), 'hex');

  -- Guardar token en tabla temporal o en la misma factura
  UPDATE public.facturas
  SET updated_at = NOW()
  WHERE id = factura_id;

  RETURN token;
END;
$function$;

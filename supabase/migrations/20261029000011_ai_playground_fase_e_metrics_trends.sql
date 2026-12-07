-- Fase E: get_ticket_metrics y get_ticket_trends (solo lectura)

CREATE OR REPLACE FUNCTION public.get_ai_playground_ticket_metrics(
  p_dias integer DEFAULT 30,
  p_estado text DEFAULT NULL,
  p_prioridad text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
WITH parametros AS (
  SELECT
    GREATEST(1, LEAST(365, COALESCE(p_dias, 30))) AS dias,
    CASE WHEN p_estado::text = ANY (enum_range(NULL::ticket_status)::text[]) THEN p_estado ELSE NULL END AS estado,
    CASE WHEN p_prioridad::text = ANY (enum_range(NULL::ticket_priority)::text[]) THEN p_prioridad ELSE NULL END AS prioridad
),
ventana AS (
  SELECT (now() - make_interval(days => parametros.dias)) AS desde, parametros.dias AS dias,
         parametros.estado AS estado, parametros.prioridad AS prioridad
  FROM parametros
),
base AS (
  SELECT t.id, t.status::text AS estado, t.priority::text AS prioridad, tc.name AS categoria,
         COALESCE(bu.name, 'Sin unidad') AS unidad,
         COALESCE(p.full_name, 'Sin técnico') AS tecnico,
         t.created_at, t.closed_at
  FROM tickets t
  CROSS JOIN ventana v
  LEFT JOIN ticket_categories tc ON tc.id = t.category_id
  LEFT JOIN helpdesk_clients hc ON hc.id = t.client_id
  LEFT JOIN business_units bu ON bu.id = hc.business_unit_id
  LEFT JOIN profiles p ON p.id = t.assigned_to
  WHERE t.merged_into IS NULL AND t.created_at >= v.desde
    AND (v.estado IS NULL OR t.status::text = v.estado)
    AND (v.prioridad IS NULL OR t.priority::text = v.prioridad)
)
SELECT jsonb_build_object(
  'herramienta', 'get_ticket_metrics',
  'periodo', jsonb_build_object('dias', v.dias, 'desde', v.desde, 'hasta', now()),
  'filtro_estado', v.estado, 'filtro_prioridad', v.prioridad,
  'total', (SELECT COUNT(*) FROM base),
  'abiertos', (SELECT COUNT(*) FROM base WHERE estado <> 'cerrado'),
  'cerrados', (SELECT COUNT(*) FROM base WHERE estado = 'cerrado'),
  'por_estado', (SELECT COALESCE(jsonb_object_agg(estado, cnt ORDER BY cnt DESC), '{}'::jsonb) FROM (SELECT estado, COUNT(*) AS cnt FROM base GROUP BY estado) x),
  'por_prioridad', (SELECT COALESCE(jsonb_object_agg(prioridad, cnt ORDER BY cnt DESC), '{}'::jsonb) FROM (SELECT prioridad, COUNT(*) AS cnt FROM base GROUP BY prioridad) x),
  'top_categorias', COALESCE((SELECT jsonb_agg(jsonb_build_object('categoria', categoria, 'abiertos', ab) ORDER BY ab DESC) FROM (SELECT categoria, COUNT(*) FILTER (WHERE estado <> 'cerrado') AS ab FROM base GROUP BY categoria ORDER BY ab DESC LIMIT 10) s), '[]'::jsonb),
  'top_unidades', COALESCE((SELECT jsonb_agg(jsonb_build_object('unidad', unidad, 'total', tot) ORDER BY tot DESC) FROM (SELECT unidad, COUNT(*) AS tot FROM base GROUP BY unidad ORDER BY tot DESC LIMIT 10) s), '[]'::jsonb),
  'top_tecnicos', COALESCE((SELECT jsonb_agg(jsonb_build_object('tecnico', tecnico, 'abiertos', ab) ORDER BY ab DESC) FROM (SELECT tecnico, COUNT(*) FILTER (WHERE estado <> 'cerrado') AS ab FROM base GROUP BY tecnico HAVING COUNT(*) FILTER (WHERE estado <> 'cerrado') > 0 ORDER BY ab DESC LIMIT 10) s), '[]'::jsonb)
)
FROM ventana v;
$$;

CREATE OR REPLACE FUNCTION public.get_ai_playground_ticket_trends(
  p_dias integer DEFAULT 30,
  p_granularidad text DEFAULT 'day',
  p_estado text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
WITH parametros AS (
  SELECT
    GREATEST(7, LEAST(365, COALESCE(p_dias, 30))) AS dias,
    CASE WHEN p_granularidad = 'month' THEN 'month' WHEN p_granularidad = 'week' THEN 'week' ELSE 'day' END AS granularidad,
    CASE WHEN p_estado::text = ANY (enum_range(NULL::ticket_status)::text[]) THEN p_estado ELSE NULL END AS estado
),
ventana AS (
  SELECT (now() - make_interval(days => parametros.dias)) AS desde, parametros.dias AS dias,
         parametros.granularidad AS granularidad, parametros.estado AS estado
  FROM parametros
),
base AS (
  SELECT t.id, t.status::text AS estado, t.created_at, t.closed_at
  FROM tickets t
  CROSS JOIN ventana v
  WHERE t.merged_into IS NULL AND t.created_at >= v.desde
    AND (v.estado IS NULL OR t.status::text = v.estado)
),
agrupado AS (
  SELECT
    CASE v.granularidad
      WHEN 'month' THEN date_trunc('month', b.created_at)
      WHEN 'week' THEN date_trunc('week', b.created_at)
      ELSE date_trunc('day', b.created_at)
    END AS periodo,
    COUNT(*) AS creados,
    COUNT(*) FILTER (WHERE b.estado = 'cerrado' AND b.closed_at IS NOT NULL) AS cerrados
  FROM base b CROSS JOIN ventana v
  GROUP BY 1
  ORDER BY periodo
)
SELECT jsonb_build_object(
  'herramienta', 'get_ticket_trends',
  'periodo', jsonb_build_object('dias', v.dias, 'desde', v.desde, 'hasta', now(), 'granularidad', v.granularidad),
  'filtro_estado', v.estado,
  'serie', COALESCE((SELECT jsonb_agg(jsonb_build_object('periodo', periodo, 'creados', creados, 'cerrados', cerrados) ORDER BY periodo) FROM agrupado), '[]'::jsonb),
  'total_creados', (SELECT COALESCE(SUM(creados), 0) FROM agrupado),
  'total_cerrados', (SELECT COALESCE(SUM(cerrados), 0) FROM agrupado)
)
FROM ventana v;
$$;

REVOKE EXECUTE ON FUNCTION public.get_ai_playground_ticket_metrics(integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_ticket_metrics(integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_ticket_metrics(integer, text, text) TO service_role;

REVOKE EXECUTE ON FUNCTION public.get_ai_playground_ticket_trends(integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_ticket_trends(integer, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_ticket_trends(integer, text, text) TO service_role;
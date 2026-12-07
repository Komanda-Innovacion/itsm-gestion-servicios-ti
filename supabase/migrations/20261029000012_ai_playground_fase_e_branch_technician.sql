-- Fase E: get_branch_ticket_metrics, get_technician_workload (solo lectura)

CREATE OR REPLACE FUNCTION public.get_ai_playground_branch_ticket_metrics(
  p_dias integer DEFAULT 30,
  p_unidad_negocio_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
WITH parametros AS (
  SELECT GREATEST(1, LEAST(365, COALESCE(p_dias, 30))) AS dias, p_unidad_negocio_id AS unidad_id
),
ventana AS (
  SELECT now() - make_interval(days => parametros.dias) AS desde, parametros.dias AS dias, parametros.unidad_id AS unidad_id
  FROM parametros
),
base AS (
  SELECT t.id, t.status::text AS estado, t.priority::text AS prioridad, tc.name AS categoria,
         COALESCE(bu.name, 'Sin unidad de negocio') AS unidad, t.created_at, t.closed_at
  FROM tickets t
  CROSS JOIN ventana v
  LEFT JOIN ticket_categories tc ON tc.id = t.category_id
  LEFT JOIN helpdesk_clients hc ON hc.id = t.client_id
  LEFT JOIN business_units bu ON bu.id = hc.business_unit_id
  WHERE t.merged_into IS NULL AND t.created_at >= v.desde
    AND (v.unidad_id IS NULL OR bu.id = v.unidad_id)
),
resumen AS (
  SELECT unidad, COUNT(*) AS total, COUNT(*) FILTER (WHERE estado <> 'cerrado') AS abiertos,
         AVG(EXTRACT(epoch FROM (closed_at - created_at)) / 3600) AS promedio_hrs
  FROM base GROUP BY unidad
)
SELECT jsonb_build_object(
  'herramienta', 'get_branch_ticket_metrics',
  'periodo', jsonb_build_object('dias', v.dias, 'desde', v.desde, 'hasta', now()),
  'filtro_unidad', v.unidad_id,
  'por_unidad', COALESCE((SELECT jsonb_agg(jsonb_build_object('unidad', unidad, 'total', total, 'abiertos', abiertos, 'promedio_resolucion_hrs', ROUND(promedio_hrs, 1)) ORDER BY total DESC) FROM resumen), '[]'::jsonb),
  'total_general', (SELECT COUNT(*) FROM base),
  'abiertos_general', (SELECT COUNT(*) FROM base WHERE estado <> 'cerrado')
)
FROM ventana v;
$$;

CREATE OR REPLACE FUNCTION public.get_ai_playground_technician_workload(
  p_dias integer DEFAULT 30,
  p_tecnico_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
WITH parametros AS (
  SELECT GREATEST(1, LEAST(365, COALESCE(p_dias, 30))) AS dias, p_tecnico_id AS tecnico_id
),
ventana AS (
  SELECT now() - make_interval(days => parametros.dias) AS desde, parametros.dias AS dias, parametros.tecnico_id AS tecnico_id
  FROM parametros
),
base AS (
  SELECT t.id, t.status::text AS estado, t.priority::text AS prioridad, tc.name AS categoria,
         COALESCE(p.full_name, 'Sin técnico') AS tecnico, t.assigned_to,
         t.created_at, t.closed_at
  FROM tickets t
  CROSS JOIN ventana v
  LEFT JOIN ticket_categories tc ON tc.id = t.category_id
  LEFT JOIN profiles p ON p.id = t.assigned_to
  WHERE t.merged_into IS NULL AND t.created_at >= v.desde
    AND (v.tecnico_id IS NULL OR t.assigned_to = v.tecnico_id)
),
resumen AS (
  SELECT tecnico, assigned_to, COUNT(*) AS total, COUNT(*) FILTER (WHERE estado <> 'cerrado') AS abiertos,
         COUNT(*) FILTER (WHERE prioridad = 'critica' AND estado <> 'cerrado') AS criticos,
         COUNT(*) FILTER (WHERE estado = 'pendiente') AS pendientes
  FROM base WHERE tecnico IS NOT NULL
  GROUP BY tecnico, assigned_to
)
SELECT jsonb_build_object(
  'herramienta', 'get_technician_workload',
  'periodo', jsonb_build_object('dias', v.dias, 'desde', v.desde, 'hasta', now()),
  'filtro_tecnico', v.tecnico_id,
  'por_tecnico', COALESCE((SELECT jsonb_agg(jsonb_build_object('tecnico', tecnico, 'tecnico_id', assigned_to, 'total', total, 'abiertos', abiertos, 'criticos_abiertos', criticos, 'pendientes', pendientes) ORDER BY abiertos DESC) FROM resumen), '[]'::jsonb),
  'abiertos_sin_asignar', (SELECT COUNT(*) FROM base WHERE estado <> 'cerrado' AND tecnico = 'Sin técnico')
)
FROM ventana v;
$$;

REVOKE EXECUTE ON FUNCTION public.get_ai_playground_branch_ticket_metrics(integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_branch_ticket_metrics(integer, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_branch_ticket_metrics(integer, uuid) TO service_role;

REVOKE EXECUTE ON FUNCTION public.get_ai_playground_technician_workload(integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_technician_workload(integer, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_technician_workload(integer, uuid) TO service_role;
-- Fase E: get_recurring_incidents y get_ticket_history (solo lectura)

CREATE OR REPLACE FUNCTION public.get_ai_playground_recurring_incidents(
  p_dias integer DEFAULT 90,
  p_min_ocurrencias integer DEFAULT 2
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
WITH parametros AS (
  SELECT GREATEST(30, LEAST(365, COALESCE(p_dias, 90))) AS dias, GREATEST(2, LEAST(50, COALESCE(p_min_ocurrencias, 2))) AS min_occ
),
ventana AS (
  SELECT now() - make_interval(days => parametros.dias) AS desde, parametros.dias AS dias, parametros.min_occ AS min_occ
  FROM parametros
),
base AS (
  SELECT t.id, t.ticket_number, t.title, t.status::text AS estado, t.priority::text AS prioridad,
         COALESCE(a.serial_number, t.asset_id::text) AS equipo_identificador,
         COALESCE(LOWER(REGEXP_REPLACE(t.title, '[\d]+', '', 'g')), 'sin-titulo') AS patron_titulo,
         t.created_at
  FROM tickets t
  LEFT JOIN assets a ON a.id = t.asset_id
  CROSS JOIN ventana v
  WHERE t.merged_into IS NULL AND t.created_at >= v.desde
),
por_equipo AS (
  SELECT equipo_identificador, COUNT(*) AS ocurrencias,
         COUNT(*) FILTER (WHERE estado <> 'cerrado') AS abiertos,
         MAX(created_at) AS ultima, MIN(created_at) AS primera
  FROM base
  WHERE equipo_identificador IS NOT NULL AND equipo_identificador <> 'sin-id'
  GROUP BY equipo_identificador
  HAVING COUNT(*) >= (SELECT min_occ FROM ventana)
),
por_titulo AS (
  SELECT patron_titulo, COUNT(*) AS ocurrencias,
         COUNT(*) FILTER (WHERE estado <> 'cerrado') AS abiertos,
         MAX(created_at) AS ultima, MIN(created_at) AS primera,
         STRING_AGG(DISTINCT estado, ', ') AS estados
  FROM base
  WHERE patron_titulo <> 'sin-titulo'
  GROUP BY patron_titulo
  HAVING COUNT(*) >= (SELECT min_occ FROM ventana)
)
SELECT jsonb_build_object(
  'herramienta', 'get_recurring_incidents',
  'periodo', jsonb_build_object('dias', v.dias, 'desde', v.desde, 'hasta', now()),
  'min_ocurrencias', v.min_occ,
  'por_equipo', COALESCE((SELECT jsonb_agg(jsonb_build_object('equipo', equipo_identificador, 'ocurrencias', ocurrencias, 'abiertos', abiertos, 'ultima_ocurrencia', ultima, 'primera_ocurrencia', primera) ORDER BY abiertos DESC, ocurrencias DESC) FROM por_equipo), '[]'::jsonb),
  'por_patrones_titulo', COALESCE((SELECT jsonb_agg(jsonb_build_object('patron_titulo', patron_titulo, 'ocurrencias', ocurrencias, 'abiertos', abiertos, 'ultima_ocurrencia', ultima, 'estados', estados) ORDER BY abiertos DESC, ocurrencias DESC) FROM por_titulo), '[]'::jsonb)
)
FROM ventana v;
$$;

CREATE OR REPLACE FUNCTION public.get_ai_playground_ticket_history(
  p_ticket_id uuid DEFAULT NULL,
  p_ticket_number text DEFAULT NULL,
  p_incluir_comentarios boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
WITH objetivo AS (
  SELECT t.id, t.ticket_number, t.title AS titulo, t.description AS descripcion,
         t.status::text AS estado, t.priority::text AS prioridad,
         tc.name AS categoria, COALESCE(p.full_name, 'Sin asignado') AS asignado,
         COALESCE(cp.full_name, 'Sin creador') AS creado_por,
         hc.full_name AS cliente, COALESCE(bu.name, 'Sin unidad') AS unidad,
         t.asset_id, COALESCE(a.serial_number, a.brand, 'Sin activo') AS activo,
         t.created_at, t.closed_at, t.merged_into
  FROM tickets t
  LEFT JOIN ticket_categories tc ON tc.id = t.category_id
  LEFT JOIN profiles p ON p.id = t.assigned_to
  LEFT JOIN profiles cp ON cp.id = t.created_by
  LEFT JOIN helpdesk_clients hc ON hc.id = t.client_id
  LEFT JOIN business_units bu ON bu.id = hc.business_unit_id
  LEFT JOIN assets a ON a.id = t.asset_id
  WHERE (p_ticket_id IS NOT NULL AND t.id = p_ticket_id)
     OR (p_ticket_number IS NOT NULL AND t.ticket_number = p_ticket_number)
  LIMIT 1
),
historial AS (
  SELECT jsonb_agg(jsonb_build_object(
    'id', h.id, 'accion', h.accion, 'campo', h.campo, 'valor_anterior', h.valor_anterior,
    'valor_nuevo', h.valor_nuevo, 'detalle', h.detalle, 'timestamp', h.created_at,
    'actor', COALESCE(prof.full_name, h.actor_nombre, 'Sistema'), 'tipo_actor', h.actor_tipo
  ) ORDER BY h.created_at) AS js
  FROM ticket_history h
  LEFT JOIN profiles prof ON prof.id = h.user_id
  CROSS JOIN objetivo o
  WHERE h.ticket_id = o.id
),
comentarios AS (
  SELECT jsonb_agg(jsonb_build_object(
    'id', c.id, 'is_internal', c.is_internal, 'texto', c.comment, 'timestamp', c.created_at,
    'autor', COALESCE(prof.full_name, c.user_id::text, 'Anónimo')
  ) ORDER BY c.created_at) AS js
  FROM ticket_comments c
  LEFT JOIN profiles prof ON prof.id = c.user_id
  CROSS JOIN objetivo o
  WHERE c.ticket_id = o.id AND p_incluir_comentarios
),
conteo AS (
  SELECT
    (SELECT COUNT(*) FROM ticket_history h CROSS JOIN objetivo o WHERE h.ticket_id = o.id) AS total_eventos,
    (SELECT COUNT(*) FROM ticket_comments c CROSS JOIN objetivo o WHERE c.ticket_id = o.id AND p_incluir_comentarios) AS total_comentarios
)
SELECT jsonb_build_object(
  'herramienta', 'get_ticket_history',
  'ticket', jsonb_build_object(
    'id', o.id, 'ticket_number', o.ticket_number, 'titulo', o.titulo,
    'descripcion', o.descripcion, 'estado', o.estado, 'prioridad', o.prioridad,
    'categoria', o.categoria, 'asignado', o.asignado, 'creado_por', o.creado_por,
    'cliente', o.cliente, 'unidad', o.unidad, 'activo', o.activo,
    'creado_en', o.created_at, 'cerrado_en', o.closed_at, 'fusionado_a', o.merged_into
  ),
  'historial', COALESCE(h.js, '[]'::jsonb),
  'comentarios', COALESCE(c.js, '[]'::jsonb),
  'total_eventos', cnt.total_eventos,
  'total_comentarios', cnt.total_comentarios
)
FROM objetivo o
CROSS JOIN historial h
CROSS JOIN comentarios c
CROSS JOIN conteo cnt;
$$;

REVOKE EXECUTE ON FUNCTION public.get_ai_playground_recurring_incidents(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_recurring_incidents(integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_recurring_incidents(integer, integer) TO service_role;

REVOKE EXECUTE ON FUNCTION public.get_ai_playground_ticket_history(uuid, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_ticket_history(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_playground_ticket_history(uuid, text, boolean) TO service_role;
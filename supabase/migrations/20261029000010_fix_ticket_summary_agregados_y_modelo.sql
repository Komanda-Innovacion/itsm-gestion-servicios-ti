-- ============================================================
-- MIGRACIÓN: Corrección de agregados de get_ai_playground_ticket_summary
--
-- Hallazgo (verificación Fase C, 2026-10-29): el bloque `resumen_general`
-- contaba GRUPOS (estado, prioridad) en lugar de TICKETS, por lo que
-- `total` devolvía 1 cuando el detalle por estado era correcto.
-- Se recalcula el resumen general sobre la tabla base y se separan las
-- agregaciones por estado y por prioridad.
--
-- Además se registra el modelo validado del AI Playground en
-- knowledge_config, para poder cambiarlo sin redesplegar la Edge Function.
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_ai_playground_ticket_summary(
  p_dias integer DEFAULT 30,
  p_estado text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
WITH
parametros AS (
  SELECT
    GREATEST(1, LEAST(365, COALESCE(p_dias, 30))) AS dias,
    CASE
      WHEN p_estado IS NULL THEN NULL
      WHEN p_estado::text = ANY (enum_range(NULL::ticket_status)::text[]) THEN p_estado
      ELSE NULL
    END AS estado
),
ventana AS (
  SELECT
    (now() - make_interval(days => parametros.dias)) AS desde,
    parametros.dias AS dias,
    parametros.estado AS estado
  FROM parametros
),
base AS (
  SELECT
    t.id,
    t.status::text AS estado,
    t.priority::text AS prioridad,
    tc.name AS categoria,
    COALESCE(bu.name, 'Sin unidad de negocio') AS unidad,
    t.created_at,
    t.closed_at
  FROM tickets t
  CROSS JOIN ventana v
  LEFT JOIN ticket_categories tc ON tc.id = t.category_id
  LEFT JOIN helpdesk_clients hc ON hc.id = t.client_id
  LEFT JOIN business_units bu ON bu.id = hc.business_unit_id
  WHERE t.merged_into IS NULL
    AND t.created_at >= v.desde
    AND (v.estado IS NULL OR t.status::text = v.estado)
),
conteo_estado AS (
  SELECT estado, COUNT(*) AS cuenta FROM base GROUP BY estado
),
conteo_prioridad AS (
  SELECT prioridad, COUNT(*) AS cuenta FROM base GROUP BY prioridad
),
resumen_general AS (
  SELECT
    (SELECT COUNT(*) FROM base) AS total,
    (SELECT COUNT(*) FROM base WHERE estado <> 'cerrado') AS abiertos,
    (SELECT COUNT(*) FROM base WHERE estado = 'cerrado') AS cerrados,
    (SELECT COALESCE(jsonb_object_agg(estado, cuenta ORDER BY cuenta DESC), '{}'::jsonb)
       FROM conteo_estado) AS por_estado,
    (SELECT COALESCE(jsonb_object_agg(prioridad, cuenta ORDER BY cuenta DESC), '{}'::jsonb)
       FROM conteo_prioridad) AS por_prioridad
),
resolucion AS (
  SELECT
    ROUND(AVG(EXTRACT(epoch FROM (closed_at - created_at)) / 3600)::numeric, 1) AS promedio_horas,
    ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(epoch FROM (closed_at - created_at)) / 3600)::numeric, 1) AS mediana_horas,
    ROUND(percentile_cont(0.9) WITHIN GROUP (ORDER BY EXTRACT(epoch FROM (closed_at - created_at)) / 3600)::numeric, 1) AS p90_horas
  FROM base
  WHERE estado = 'cerrado' AND closed_at IS NOT NULL
),
por_categoria AS (
  SELECT
    COALESCE(categoria, 'Sin categoría') AS categoria,
    COUNT(*) AS total,
    COUNT(*) FILTER (WHERE estado <> 'cerrado') AS abiertos,
    COUNT(*) FILTER (WHERE prioridad = 'critica' AND estado <> 'cerrado') AS criticos_abiertos
  FROM base
  GROUP BY 1
  ORDER BY total DESC
),
por_unidad AS (
  SELECT
    unidad,
    COUNT(*) AS total,
    COUNT(*) FILTER (WHERE estado <> 'cerrado') AS abiertos
  FROM base
  GROUP BY 1
  ORDER BY total DESC
),
resumen_categoria_json AS (
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'categoria', categoria, 'total', total, 'abiertos', abiertos, 'criticos_abiertos', criticos_abiertos
  ) ORDER BY total DESC), '[]'::jsonb) AS js
  FROM por_categoria
),
resumen_unidad_json AS (
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'unidad', unidad, 'total', total, 'abiertos', abiertos
  ) ORDER BY total DESC), '[]'::jsonb) AS js
  FROM por_unidad
)
SELECT jsonb_build_object(
  'herramienta', 'get_ticket_summary',
  'periodo', jsonb_build_object(
    'dias', v.dias,
    'desde', v.desde,
    'hasta', now()
  ),
  'filtro_estado', v.estado,
  'resumen_general', jsonb_build_object(
    'total', rg.total, 'abiertos', rg.abiertos, 'cerrados', rg.cerrados,
    'por_estado', rg.por_estado, 'por_prioridad', rg.por_prioridad
  ),
  'tiempo_resolucion_hrs', jsonb_build_object(
    'promedio', r.promedio_horas,
    'mediana_p50', r.mediana_horas,
    'p90', r.p90_horas,
    'muestra', (SELECT COUNT(*) FROM base WHERE estado = 'cerrado' AND closed_at IS NOT NULL)
  ),
  'por_categoria', rc.js,
  'por_unidad_negocio', ru.js
)
FROM ventana v
CROSS JOIN resumen_general rg
CROSS JOIN resolucion r
CROSS JOIN resumen_categoria_json rc
CROSS JOIN resumen_unidad_json ru
$$;

-- Modelo del AI Playground, validado con pruebas reales de tool-calling
-- (2026-10-29). Se puede cambiar desde la tabla sin redesplegar.
INSERT INTO knowledge_config (clave, valor, tipo, descripcion)
VALUES (
  'playground_modelo_openrouter',
  'nvidia/nemotron-3.5-super-vl:free',
  'texto',
  'Modelo de OpenRouter usado por el AI Playground (solo rol owner). Validado: tool-calling correcto.'
)
ON CONFLICT (clave) DO UPDATE
SET valor = EXCLUDED.valor,
    descripcion = EXCLUDED.descripcion,
    updated_at = now();

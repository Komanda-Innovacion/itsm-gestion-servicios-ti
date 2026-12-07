-- Fase 6.4 (fix): Corrección de get_category_accuracy
-- El bug: la función unía las correcciones al ticket por su category_id ACTUAL,
-- pero tras una corrección el ticket ya no está en la categoría sugerida (errónea),
-- por lo que la corrección nunca se atribuía a ninguna categoría y no aparecía en
-- Settings > Clasificación IA.
-- Ahora la precisión se calcula sobre las categorías que la IA SUGUIRIÓ
-- (categoria_sugerida_id) y las correcciones se cuentan cuando el usuario cambió
-- a una categoría distinta (categoria_corregida_id <> categoria sugerida).

CREATE OR REPLACE FUNCTION get_category_accuracy()
RETURNS TABLE (
  categoria_id UUID,
  categoria_nombre VARCHAR,
  total_tickets BIGINT,
  correcciones BIGINT,
  precision_pct DECIMAL(5,2)
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    tc.id AS categoria_id,
    tc.name AS categoria_nombre,
    COUNT(DISTINCT t.id)::BIGINT AS total_tickets,
    COUNT(DISTINCT tcc.id)::BIGINT AS correcciones,
    CASE
      WHEN COUNT(DISTINCT t.id) > 0
      THEN ROUND(((COUNT(DISTINCT t.id) - COUNT(DISTINCT tcc.id))::DECIMAL / COUNT(DISTINCT t.id)) * 100, 2)
      ELSE 100::DECIMAL
    END AS precision_pct
  FROM ticket_categories tc
  LEFT JOIN tickets t ON t.categoria_sugerida_id = tc.id
  LEFT JOIN ticket_category_corrections tcc
    ON tcc.ticket_id = t.id
    AND tcc.categoria_sugerida_id = tc.id
    AND tcc.categoria_corregida_id <> tc.id
  GROUP BY tc.id, tc.name
  ORDER BY precision_pct ASC NULLS LAST;
END;
$$ LANGUAGE plpgsql;

-- Fase 6.4: Aprendizaje por Correcciones Manuales
-- Tabla para registrar correcciones de categorías de tickets

-- Tabla para tracking de correcciones de categorías
CREATE TABLE IF NOT EXISTS ticket_category_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  categoria_sugerida_id UUID REFERENCES ticket_categories(id),
  categoria_corregida_id UUID REFERENCES ticket_categories(id),
  usuario_id UUID REFERENCES profiles(id),
  fecha_correccion TIMESTAMPTZ DEFAULT NOW(),
  comentario TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índices para optimización
CREATE INDEX IF NOT EXISTS idx_ticket_category_corrections_ticket ON ticket_category_corrections(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_category_corrections_categoria_sugerida ON ticket_category_corrections(categoria_sugerida_id);
CREATE INDEX IF NOT EXISTS idx_ticket_category_corrections_categoria_corregida ON ticket_category_corrections(categoria_corregida_id);
CREATE INDEX IF NOT EXISTS idx_ticket_category_corrections_fecha ON ticket_category_corrections(fecha_correccion DESC);

-- Habilitar RLS
ALTER TABLE ticket_category_corrections ENABLE ROW LEVEL SECURITY;

-- Política RLS
CREATE POLICY "Users can view corrections" ON ticket_category_corrections
  FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Users can insert corrections" ON ticket_category_corrections
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

-- Agregar columna categoria_sugerida a tickets si no existe
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'tickets' AND column_name = 'categoria_sugerida_id'
  ) THEN
    ALTER TABLE tickets ADD COLUMN categoria_sugerida_id UUID REFERENCES ticket_categories(id);
  END IF;
END $$;

-- Función para calcular precisión por categoría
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
    COUNT(t.id)::BIGINT AS total_tickets,
    COUNT(tcc.id)::BIGINT AS correcciones,
    CASE 
      WHEN COUNT(t.id) > 0 
      THEN ROUND(((COUNT(t.id) - COUNT(tcc.id))::DECIMAL / COUNT(t.id)) * 100, 2)
      ELSE 100::DECIMAL
    END AS precision_pct
  FROM ticket_categories tc
  LEFT JOIN tickets t ON t.category_id = tc.id
  LEFT JOIN ticket_category_corrections tcc 
    ON tcc.ticket_id = t.id 
    AND tcc.categoria_sugerida_id = tc.id
  GROUP BY tc.id, tc.name
  ORDER BY precision_pct ASC NULLS LAST;
END;
$$ LANGUAGE plpgsql;

-- Función para obtener correcciones frecuentes (keywords sugeridos)
CREATE OR REPLACE FUNCTION get_suggested_keywords_for_category(p_categoria_id UUID)
RETURNS TABLE (
  palabra VARCHAR,
  frecuencia INT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    LOWER(word) AS palabra,
    COUNT(*)::INT AS frecuencia
  FROM (
    SELECT unnest(string_to_array(LOWER(t.description), ' ')) AS word
    FROM tickets t
    JOIN ticket_category_corrections tcc ON tcc.ticket_id = t.id
    WHERE tcc.categoria_corregida_id = p_categoria_id
      AND LENGTH(word) > 3
  ) words
  GROUP BY word
  ORDER BY frecuencia DESC
  LIMIT 20;
END;
$$ LANGUAGE plpgsql;

-- Auto-aplicar keywords sugeridas desde correcciones
-- Analiza tickets que fueron corregidos a una categoría y extrae palabras frecuentes
-- para enriquecer automaticamente las keywords de esa categoría

CREATE OR REPLACE FUNCTION apply_suggested_keywords(p_min_frecuencia INT DEFAULT 2)
RETURNS TABLE (
  categoria_id UUID,
  categoria_nombre VARCHAR,
  keywords_agregadas INT,
  total_keywords INT
) AS $$
DECLARE
  v_cat RECORD;
  v_palabra VARCHAR;
  v_count INT;
  v_added INT;
BEGIN
  FOR v_cat IN 
    SELECT DISTINCT tcc.categoria_corregida_id AS id, tc.name
    FROM ticket_category_corrections tcc
    JOIN ticket_categories tc ON tc.id = tcc.categoria_corregida_id
    WHERE tcc.categoria_corregida_id IS NOT NULL
  LOOP
    v_added := 0;
    
    FOR v_palabra, v_count IN
      SELECT word, COUNT(*)::INT AS freq
      FROM (
        SELECT LOWER(unnest(string_to_array(regexp_replace(t.description, '[^a-zA-ZáéíóúñÁÉÍÓÚÑ ]', ' ', 'g'), ' '))) AS word
        FROM tickets t
        JOIN ticket_category_corrections tcc ON tcc.ticket_id = t.id
        WHERE tcc.categoria_corregida_id = v_cat.id
          AND t.description IS NOT NULL
      ) words
      WHERE LENGTH(word) > 3
        AND word NOT IN ('para', 'con', 'por', 'las', 'los', 'que', 'del', 'una', 'como', 'mas', 'pero', 'esta', 'este')
      GROUP BY word
      HAVING COUNT(*) >= p_min_frecuencia
      ORDER BY COUNT(*) DESC
      LIMIT 10
    LOOP
      UPDATE ticket_categories
      SET keywords = COALESCE(keywords, '{}') || ARRAY[v_palabra]
      WHERE id = v_cat.id
        AND NOT COALESCE(keywords, '{}') @> ARRAY[v_palabra];
      
      IF FOUND THEN
        v_added := v_added + 1;
      END IF;
    END LOOP;
    
    categoria_id := v_cat.id;
    categoria_nombre := v_cat.name;
    keywords_agregadas := v_added;
    
    SELECT COALESCE(array_length(keywords, 1), 0) INTO total_keywords
    FROM ticket_categories WHERE id = v_cat.id;
    
    RETURN NEXT;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

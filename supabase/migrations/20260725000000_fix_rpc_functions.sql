-- ============================================
-- FIX: Funciones RPC de clasificacion IA
-- Issues corregidos:
--   1) get_suggested_keywords_for_category: error "column word does not exist"
--      - El WHERE LENGTH(word) > 3 estaba en el scope interno antes de que
--        word se definiera. Movido al scope externo de la subquery `words`.
--   2) get_suggested_keywords_for_category: error "Returned type text does
--      not match expected type character varying"
--      - Casts explicitos a text en lugar de varchar.
--   3) troceado de strings: convertido a lowercase + string_to_array
--      correctamente.
--   4) SECURITY DEFINER agregado para bypasear RLS y permitir que admin
--      ejecute UPDATE sobre ticket_categories desde una funcion RPC.
--   5) APPLY_SUGGESTED_KEYWORDS: mantenido RETURNS TABLE con tipos concretos.
--   6) Reload schema cache PostgREST via NOTIFY pgrst, 'reload schema'.
-- ============================================

DROP FUNCTION IF EXISTS public.get_suggested_keywords_for_category(uuid);

CREATE FUNCTION public.get_suggested_keywords_for_category(p_categoria_id uuid)
RETURNS TABLE(palabra text, frecuencia integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    LOWER(word)::text AS palabra,
    COUNT(*)::INT AS frecuencia
  FROM (
    SELECT unnest(string_to_array(LOWER(t.description), ' ')) AS word
    FROM tickets t
    JOIN ticket_category_corrections tcc ON tcc.ticket_id = t.id
    WHERE tcc.categoria_corregida_id = p_categoria_id
      AND t.description IS NOT NULL
  ) words
  WHERE LENGTH(word) > 3
  GROUP BY word
  ORDER BY frecuencia DESC
  LIMIT 20;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_suggested_keywords_for_category(uuid) TO anon, authenticated;

-- ============================================
-- apply_suggested_keywords: DROP and recreate with varchar casts
-- ============================================
DROP FUNCTION IF EXISTS public.apply_suggested_keywords(integer);

CREATE FUNCTION public.apply_suggested_keywords(p_min_frecuencia integer DEFAULT 2)
RETURNS TABLE(categoria_id uuid, categoria_nombre character varying, keywords_agregadas integer, total_keywords integer)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_cat RECORD;
  v_palabra TEXT;
  v_count INT;
  v_added INT;
BEGIN
  FOR v_cat IN
    SELECT DISTINCT tcc.categoria_corregida_id AS id, tc.name AS nombre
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
    categoria_nombre := v_cat.nombre;
    keywords_agregadas := v_added;

    SELECT COALESCE(array_length(keywords, 1), 0) INTO total_keywords
    FROM ticket_categories WHERE id = v_cat.id;

    RETURN NEXT;
  END LOOP;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.apply_suggested_keywords(integer) TO anon, authenticated;

-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

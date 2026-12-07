-- ============================================
-- FIX: Eliminar ruido de email de las keywords sugeridas
-- ============================================
-- Issues corregidos:
--   1) Eliminar prefijo "Recibido por correo de:" y los emails mencionados
--   2) Eliminar email_id HTML comments (<!-- email_id:... -->)
--   3) Eliminar URLs (http/https/www)
--   4) Eliminar firmas de móvil comunes (BlueMail, iPhone, Android, etc.)
--   5) Eliminar headers de reply (De:, Para:, Asunto:, Enviado el:)
--   6) Ampliar stopwords con ruido tipico de email
--   7) Excluir palabras con numeros, caracteres especiales
-- ============================================

-- ============================================
-- Helper: preprocesar texto del ticket description
-- Elimina metadata, URLs, emails, firmas tipicas y HTML comments
-- ============================================
CREATE OR REPLACE FUNCTION public.clean_ticket_text(p_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $function$
  SELECT
    -- Reemplazar cualquier caracter que no sea letra (incluida ñ y acentos) por espacio
    -- Esto normaliza separadores y elimina puntuacion pegada a palabras
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                regexp_replace(
                  regexp_replace(
                    regexp_replace(
                      regexp_replace(p_text, '<!--[\s\S]*?-->', '', 'g'),
                      '\*{0,2}Recibido por correo de:\*{0,2}\s*[^\n]*', '', 'gi'
                    ),
                    '\bhttps?://[^\s]+', '', 'gi'
                  ),
                  '\bwww\.[^\s]+', '', 'gi'
                ),
                '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}', '', 'g'
              ),
              '(?i)(obt[eé]n|descarga|descarg[aá]|get|download)\s+(bluemail|blue\s?mail|gmail|outlook)[^\n]*', '', 'gi'
            ),
            '(?i)enviado desde (mi\s+)?(iphone|android|blackberry|c[eé]lular|m[oó]vil)[^\n]*', '', 'gi'
          ),
          '(?i)sent from (my\s+)?(iphone|android|blackberry|mobile|cellphone)[^\n]*', '', 'gi'
        ),
        '(?i)^(de|para|asunto|enviado el|fecha|cc|cco|reply-to):\s.+$', '', 'gm'
      ),
      '[^a-zA-ZáéíóúñÁÉÍÓÚÑ]', ' ', 'g'
    );
$function$;

-- ============================================
-- get_suggested_keywords_for_category (mejorado)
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
    SELECT unnest(string_to_array(
      LOWER(public.clean_ticket_text(t.description)), ' '
    )) AS word
    FROM tickets t
    JOIN ticket_category_corrections tcc ON tcc.ticket_id = t.id
    WHERE tcc.categoria_corregida_id = p_categoria_id
      AND t.description IS NOT NULL
  ) words
  WHERE LENGTH(word) > 3
    -- Solo palabras alfabeticas (excluye numeros/codigos/URLs residuales)
    AND word ~ '^[a-záéíóúñ]+$'
    -- Stopwords basicas del español
    AND word NOT IN (
      'para','con','por','las','los','que','del','una','como','mas','pero',
      'esta','este','ello','ella','ante','todo','tiene','cada','muy','así',
      'aún','sin','entre','cuando','donde','quien','cual','tanto','poco',
      'mucho','gran','eso','esa','ser','puede','hace','dice','sido','segun',
      'sus','desde','hasta','también','asi','mas','solo','son','fue','sera',
      -- Ruido tipico de email
      'obten','obtén','obtiene','descargar','descarga','bluemail','gmail',
      'outlook','yahoo','hotmail','sent','from','enviado','iphone','android',
      'blackberry','mobile','movil','móvil','celular','whatsapp','telegram',
      'saludos','saludo','gracias','gracia','estimado','estimada','hola',
      'buenos','buenas','días','día','tardes','tarde','noches','mexico',
      'mexicano','asunto','correo','para','favor','poder','gracias',
      'telefono','teléfono','tel','extension','ext','asunto','gracias',
      'bye','atentamente','cordialmente','saludos','saludo'
    )
  GROUP BY word
  ORDER BY frecuencia DESC
  LIMIT 20;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_suggested_keywords_for_category(uuid) TO anon, authenticated;

-- ============================================
-- apply_suggested_keywords (mejorado)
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
        SELECT unnest(string_to_array(
          LOWER(public.clean_ticket_text(t.description)), ' '
        )) AS word
        FROM tickets t
        JOIN ticket_category_corrections tcc ON tcc.ticket_id = t.id
        WHERE tcc.categoria_corregida_id = v_cat.id
          AND t.description IS NOT NULL
      ) words
      WHERE LENGTH(word) > 3
        AND word ~ '^[a-záéíóúñ]+$'
        AND word NOT IN (
          'para','con','por','las','los','que','del','una','como','mas','pero',
          'esta','este','ello','ella','ante','todo','tiene','cada','muy','así',
          'aún','sin','entre','cuando','donde','quien','cual','tanto','poco',
          'mucho','gran','eso','esa','ser','puede','hace','dice','sido','segun',
          'sus','desde','hasta','también','asi','mas','solo','son','fue','sera',
          -- Ruido tipico de email
          'obten','obtén','obtiene','descargar','descarga','bluemail','gmail',
          'outlook','yahoo','hotmail','sent','from','enviado','iphone','android',
          'blackberry','mobile','movil','móvil','celular','whatsapp','telegram',
          'saludos','saludo','gracias','gracia','estimado','estimada','hola',
          'buenos','buenas','días','día','tardes','tarde','noches','mexico',
          'mexicano','asunto','correo','para','favor','poder','gracias',
          'telefono','teléfono','tel','extension','ext','asunto','gracias',
          'bye','atentamente','cordialmente','saludos','saludo'
        )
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

-- ============================================================================
-- PARIDAD DE ACCESO: owner = admin + AI Playground
--
-- Decisión del propietario del proyecto (2026-10-28): el rol owner conserva
-- todas las capacidades del administrador (antes era un rol de solo lectura
-- operativo) y mantiene su acceso exclusivo al AI Playground.
--
-- Estrategia:
--   1. is_admin_user() pasa a incluir 'owner': todas las políticas que usan
--      el helper heredan la paridad sin reescribirse.
--   2. Reescritura dinámica de cada política del esquema public cuya
--      definición contiene `role = 'admin'` (con o sin cast ::text y con
--      cualquier calificación de tabla) para cambiarla por
--      `role IN ('admin','owner')`. La reescritura es fidedigna: lee
--      pg_policies y recrea cada política con su nombre/AS/comando/roles/
--      USING/WITH CHECK originales, cambiando únicamente la expresión.
--   3. Verificación: si tras la reescritura sobrevive alguna política con
--      `role = 'admin'` literal, la migración aborta (nada queda a medias).
--   4. portal_analytics_summary() pasa a validar el rol con el helper, para
--      que futuros ajustes de semántica de roles vivan en un solo lugar.
--
-- No se toca el trigger profiles_role_guard (su regla 2 ya acepta admin y
-- owner) ni las políticas del esquema storage.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Helper de paridad
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin_user(user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = user_id AND p.role IN ('admin', 'owner')
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. Reescritura dinámica de políticas admin-only del esquema public
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r record;
  roles_list text;
  nuevo_qual text;
  nuevo_wchk text;
  stmt text;
  modificadas integer := 0;
  pendientes integer;
BEGIN
  FOR r IN
    SELECT p.schemaname, p.tablename, p.policyname, p.permissive,
           p.roles, p.cmd,
           COALESCE(p.qual, '') AS qual,
           COALESCE(p.with_check, '') AS wchk
    FROM pg_policies p
    WHERE p.schemaname = 'public'
  LOOP
    nuevo_qual := regexp_replace(
      COALESCE(r.qual, ''),
      'role[[:space:]]*=[[:space:]]*''admin''(::text)?',
      'role IN (''admin'',''owner'')',
      'g'
    );
    nuevo_wchk := regexp_replace(
      COALESCE(r.wchk, ''),
      'role[[:space:]]*=[[:space:]]*''admin''(::text)?',
      'role IN (''admin'',''owner'')',
      'g'
    );

    IF nuevo_qual IS DISTINCT FROM COALESCE(r.qual, '')
       OR nuevo_wchk IS DISTINCT FROM COALESCE(r.wchk, '') THEN
      SELECT string_agg(quote_ident(rol), ', ')
        INTO roles_list
        FROM unnest(r.roles::text[]) AS rol;

      stmt := format(
        'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s',
        r.policyname, r.schemaname, r.tablename, r.permissive, r.cmd, roles_list
      );
      IF nuevo_qual <> '' THEN
        stmt := stmt || format(' USING (%s)', nuevo_qual);
      END IF;
      IF nuevo_wchk <> '' THEN
        stmt := stmt || format(' WITH CHECK (%s)', nuevo_wchk);
      END IF;

      EXECUTE format(
        'DROP POLICY %I ON %I.%I', r.policyname, r.schemaname, r.tablename
      );
      EXECUTE stmt;
      modificadas := modificadas + 1;
      RAISE NOTICE 'Paridad owner aplicada a política % de %.%', r.policyname, r.schemaname, r.tablename;
    END IF;
  END LOOP;

  RAISE NOTICE 'Políticas reescritas para paridad owner: %', modificadas;

  -- Verificación: ninguna política admin-only puede sobrevivir con el
  -- literal `role = 'admin'` (con paridad, owner debe heredar su acceso).
  SELECT count(*) INTO pendientes
  FROM pg_policies p
  WHERE p.schemaname = 'public'
    AND (COALESCE(p.qual, '') || COALESCE(p.with_check, '')) ~ 'role[[:space:]]*=[[:space:]]*''admin''';

  IF pendientes > 0 THEN
    RAISE EXCEPTION 'Aún quedan % políticas con role = ''admin''; revisar formato no contemplado', pendientes;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. portal_analytics_summary: guard por helper (misma lógica de negocio)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.portal_analytics_summary(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $funcion$
DECLARE
  v_result jsonb;
BEGIN
  IF NOT public.is_admin_user(auth.uid()) THEN
    RAISE EXCEPTION 'Solo los administradores pueden consultar la analítica del portal';
  END IF;

  WITH window_sessions AS (
    SELECT * FROM portal_chat_sessions
    WHERE created_at >= now() - make_interval(days => p_days)
  ),
  enriched AS (
    SELECT s.*,
      CASE
        WHEN s.estado <> 'activa' THEN s.estado
        WHEN now() - COALESCE(
          (SELECT MAX(m.created_at) FROM portal_chat_messages m WHERE m.session_id = s.id),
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
      FROM portal_chat_messages m
      WHERE m.role = 'user'
        AND m.created_at >= now() - make_interval(days => p_days)
    ),
    'resueltas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'resuelta'),
    'escaladas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'escalada'),
    'abandonadas', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'abandonada'),
    'en_curso', (SELECT COUNT(*) FROM enriched WHERE estado_calculado = 'activa'),
    'conversion_ticket', (
      SELECT COUNT(*) FROM enriched
      WHERE estado_calculado = 'escalada' AND ticket_id IS NOT NULL
    ),
    'tiempo_promedio_consulta_ticket_horas', (
      SELECT ROUND(AVG(EXTRACT(epoch FROM (t.cerrada - s.created_at)) / 3600)::numeric, 1)
      FROM enriched s
      JOIN tickets t ON t.id = s.ticket_id
      WHERE s.ticket_id IS NOT NULL
        AND t.created_at >= now() - make_interval(days => p_days)
    ),
    'respuestas_sin_contexto', (
      SELECT COUNT(*)
      FROM portal_chat_messages m
      WHERE m.role = 'assistant'
        AND m.created_at >= now() - make_interval(days => p_days)
        AND (m.fuentes IS NULL OR jsonb_array_length(m.fuentes) = 0)
    ),
    'sesiones_sin_fuentes', (
      SELECT COUNT(*)
      FROM portal_chat_messages m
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
        FROM portal_chat_messages m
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
        FROM article_feedback a
        JOIN knowledge_articles k ON k.id = a.article_id
        WHERE a.created_at >= now() - make_interval(days => p_days)
        GROUP BY k.id, k.title
        ORDER BY utiles DESC
        LIMIT 10
      ) z
    )
  ) INTO v_result;

  RETURN v_result;
END;
$funcion$;

-- ============================================================================
-- Módulo EOS/Traction — Fase 3: métricas automáticas, cron y alertas
--
-- Nombres reales del repo (la Fase 1 ya creó estas tablas):
--   * El prompt menciona `eos_metricas_valor`; la tabla real de valores
--     semanales es `public.eos_scorecard_semanas` (metrica_id, semana_inicio,
--     meta, valor, updated_at).
--   * El prompt menciona `eos_metricas`; la tabla real de métricas es
--     `public.eos_scorecard_metricas` (direccion, owner_id, meta, orden...).
--   * Los estados reales de un Rock son 'no_iniciado', 'en_proceso',
--     'en_riesgo', 'completado' y 'cancelado'. El prompt dice 'hecho'; el
--     estado real equivalente es 'completado'.
--   * `ticket_history.accion` real usa 'asignacion' para asignaciones y
--     reasignaciones; una reasignación se identifica porque `valor_anterior`
--     no es nulo/vacío (la asignación inicial parte de NULL).
--   * Los tickets usan el enum `ticket_status` ('sin_asignar','nuevo',
--     'abierto','pendiente','cerrado') y la fecha de cierre es `closed_at`.
--   * Los To-Dos viven en `public.meeting_action_items` (deadline, status
--     'pendiente'|'en_progreso'|'completada'|'cancelada').
--
-- Qué hace:
--   1. Agrega a `eos_scorecard_metricas` las columnas `fuente` ('manual'|'auto')
--      y `clave_automatica` (identificador estable de la métrica calculada).
--      Se hace con migración nueva para no reescribir la Fase 1.
--   2. Siembra las 8 métricas automáticas (sin meta: el admin define la meta).
--   3. Crea `v_eos_metricas_auto(p_semana)` que calcula los 8 valores semanales
--      al corte del domingo (semana = lunes UTC, como el resto del Scorecard).
--   4. Crea `eos_sync_metricas(p_semana)` SECURITY DEFINER que hace upsert en
--      `eos_scorecard_semanas` para las métricas con fuente='auto' usando
--      `clave_automatica`, y registra alertas cuando una métrica queda en rojo.
--   5. Crea `eos_alertas` (bandeja de alertas para push) y un trigger sobre
--      `eos_rocks` que registra alerta cuando un Rock pasa a 'en_riesgo'.
--   6. Programa `eos-sync-metricas` con pg_cron (lunes 08:00 UTC) si pg_cron
--      está instalado, siguiendo el patrón de las migraciones de cron.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Columnas de origen en las métricas del Scorecard
-- ----------------------------------------------------------------------------
ALTER TABLE public.eos_scorecard_metricas
  ADD COLUMN IF NOT EXISTS fuente text NOT NULL DEFAULT 'manual';

ALTER TABLE public.eos_scorecard_metricas
  ADD COLUMN IF NOT EXISTS clave_automatica text;

ALTER TABLE public.eos_scorecard_metricas
  DROP CONSTRAINT IF EXISTS eos_scorecard_metricas_fuente_check;

ALTER TABLE public.eos_scorecard_metricas
  ADD CONSTRAINT eos_scorecard_metricas_fuente_check
  CHECK (fuente IN ('manual', 'auto'));

ALTER TABLE public.eos_scorecard_metricas
  DROP CONSTRAINT IF EXISTS eos_scorecard_metricas_clave_auto_check;

ALTER TABLE public.eos_scorecard_metricas
  ADD CONSTRAINT eos_scorecard_metricas_clave_auto_check
  CHECK (
    clave_automatica IS NULL
    OR clave_automatica IN (
      'tickets_abiertos',
      'tickets_resueltos_semana',
      'primera_respuesta_h',
      'resolucion_dias',
      'pct_l1',
      'backlog_48h',
      'rocks_verde',
      'todos_vencidos'
    )
  );

ALTER TABLE public.eos_scorecard_metricas
  DROP CONSTRAINT IF EXISTS eos_scorecard_metricas_auto_clave_check;

ALTER TABLE public.eos_scorecard_metricas
  ADD CONSTRAINT eos_scorecard_metricas_auto_clave_check
  CHECK (fuente = 'manual' OR clave_automatica IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS eos_scorecard_metricas_clave_automatica_idx
  ON public.eos_scorecard_metricas (clave_automatica)
  WHERE clave_automatica IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 2. Semilla de las 8 métricas automáticas (idempotente por clave)
--    La meta queda NULL para que el admin la defina desde el Scorecard; sin
--    meta la métrica se muestra con valor pero sin semáforo rojo/verde.
-- ----------------------------------------------------------------------------
WITH metricas_auto (clave_automatica, nombre, descripcion, unidad, direccion, orden) AS (
  VALUES
    ('tickets_abiertos', 'Tickets abiertos',
      'Tickets cuyo estatus no era cerrado al corte del domingo.', 'tickets', 'menor_mejor', 10),
    ('tickets_resueltos_semana', 'Tickets resueltos en la semana',
      'Tickets con closed_at dentro de la semana lun-dom.', 'tickets', 'mayor_mejor', 20),
    ('primera_respuesta_h', 'Primera respuesta',
      'Promedio en horas entre la creación del ticket y el primer comentario de usuario.', 'horas', 'menor_mejor', 30),
    ('resolucion_dias', 'Tiempo de resolución',
      'Promedio en días entre created_at y closed_at de los tickets cerrados en la semana.', 'días', 'menor_mejor', 40),
    ('pct_l1', '% resueltos L1',
      'Porcentaje de tickets cerrados en la semana sin reasignación en ticket_history.', '%', 'mayor_mejor', 50),
    ('backlog_48h', 'Backlog sin asignar > 48 h',
      'Tickets sin assigned_to por más de 48 h al corte del domingo.', 'tickets', 'menor_mejor', 60),
    ('rocks_verde', 'Rocks completados del trimestre',
      'Porcentaje de Rocks del trimestre en estado completado (excluye cancelados).', '%', 'mayor_mejor', 70),
    ('todos_vencidos', 'To-Dos vencidos',
      'Acciones de minuta vencidas y sin completar al corte del domingo.', 'tareas', 'menor_mejor', 80)
)
INSERT INTO public.eos_scorecard_metricas (
  nombre, descripcion, unidad, meta, direccion, owner_id, orden, activo,
  fuente, clave_automatica
)
SELECT
  m.nombre,
  m.descripcion,
  m.unidad,
  NULL,
  m.direccion,
  NULL,
  m.orden,
  true,
  'auto',
  m.clave_automatica
FROM metricas_auto m
WHERE NOT EXISTS (
  SELECT 1
  FROM public.eos_scorecard_metricas existente
  WHERE existente.clave_automatica = m.clave_automatica
);

-- ----------------------------------------------------------------------------
-- 3. Cálculo semanal de métricas automáticas
--    p_semana: lunes de la semana EOS (cualquier fecha se normaliza al lunes).
--    Sin parámetro calcula la última semana cerrada (lunes anterior a hoy).
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.v_eos_metricas_auto(p_semana date DEFAULT NULL)
RETURNS TABLE(clave text, semana date, valor numeric)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_base date;
  v_semana date;
  v_inicio timestamptz;
  v_corte timestamptz;
  v_trimestre text;
  v_tickets_abiertos numeric;
  v_tickets_resueltos numeric;
  v_primera_respuesta_h numeric;
  v_resolucion_dias numeric;
  v_pct_l1 numeric;
  v_backlog_48h numeric;
  v_rocks_verde numeric;
  v_todos_vencidos numeric;
BEGIN
  v_base := COALESCE(p_semana, (CURRENT_DATE - INTERVAL '7 days')::date);
  v_semana := date_trunc('week', v_base::timestamp)::date;
  v_inicio := (v_semana::timestamp AT TIME ZONE 'UTC');
  v_corte := ((v_semana + 7)::timestamp AT TIME ZONE 'UTC');

  v_trimestre := to_char(v_semana, 'YYYY') || '-Q' ||
    (((EXTRACT(MONTH FROM v_semana)::int - 1) / 3) + 1)::text;

  -- tickets_abiertos: abiertos al corte del domingo (creados antes del corte y
  -- sin cierre previo al corte).
  SELECT COUNT(*)
  INTO v_tickets_abiertos
  FROM public.tickets t
  WHERE t.created_at < v_corte
    AND (
      (t.closed_at IS NULL AND t.status::text <> 'cerrado')
      OR t.closed_at >= v_corte
    );

  -- tickets_resueltos_semana: closed_at dentro de la semana lun-dom.
  SELECT COUNT(*)
  INTO v_tickets_resueltos
  FROM public.tickets t
  WHERE t.closed_at >= v_inicio
    AND t.closed_at < v_corte;

  -- primera_respuesta_h: promedio (min comentario de usuario - created_at) / 3600.
  WITH comentarios AS (
    SELECT
      t.id,
      t.created_at,
      MIN(tc.created_at) AS primer_comentario
    FROM public.tickets t
    JOIN public.ticket_comments tc
      ON tc.ticket_id = t.id
     AND tc.user_id IS NOT NULL
     AND COALESCE(tc.is_internal, false) = false
    WHERE t.created_at >= v_inicio
      AND t.created_at < v_corte
    GROUP BY t.id, t.created_at
  )
  SELECT ROUND(
    AVG(GREATEST(EXTRACT(epoch FROM (c.primer_comentario - c.created_at)) / 3600, 0))::numeric,
    2
  )
  INTO v_primera_respuesta_h
  FROM comentarios c;

  -- resolucion_dias: promedio (closed_at - created_at) / 86400 en cierres de la semana.
  SELECT ROUND(
    AVG(GREATEST(EXTRACT(epoch FROM (t.closed_at - t.created_at)) / 86400, 0))::numeric,
    2
  )
  INTO v_resolucion_dias
  FROM public.tickets t
  WHERE t.closed_at >= v_inicio
    AND t.closed_at < v_corte
    AND t.created_at IS NOT NULL;

  -- pct_l1: % de cerrados en la semana sin reasignación en ticket_history.
  WITH resueltos AS (
    SELECT t.id
    FROM public.tickets t
    WHERE t.closed_at >= v_inicio
      AND t.closed_at < v_corte
  )
  SELECT CASE
    WHEN COUNT(*) = 0 THEN 0::numeric
    ELSE ROUND(
      100.0 * COUNT(*) FILTER (
        WHERE NOT EXISTS (
          SELECT 1
          FROM public.ticket_history h
          WHERE h.ticket_id = r.id
            AND h.accion = 'asignacion'
            AND h.valor_anterior IS NOT NULL
            AND btrim(h.valor_anterior) <> ''
            AND (h.valor_nuevo IS NULL OR h.valor_anterior <> h.valor_nuevo)
        )
      ) / COUNT(*),
      2
    )
  END
  INTO v_pct_l1
  FROM resueltos r;

  -- backlog_48h: sin assigned_to por más de 48 h y aún abiertos al corte.
  SELECT COUNT(*)
  INTO v_backlog_48h
  FROM public.tickets t
  WHERE t.assigned_to IS NULL
    AND t.created_at <= v_corte - INTERVAL '48 hours'
    AND (
      (t.closed_at IS NULL AND t.status::text <> 'cerrado')
      OR t.closed_at >= v_corte
    );

  -- rocks_verde: % de Rocks del trimestre en estado real 'completado'
  -- (equivalente al 'hecho' del prompt), excluyendo cancelados del denominador.
  SELECT CASE
    WHEN COUNT(*) = 0 THEN 0::numeric
    ELSE ROUND(
      100.0 * COUNT(*) FILTER (WHERE r.estado = 'completado') / COUNT(*),
      2
    )
  END
  INTO v_rocks_verde
  FROM public.eos_rocks r
  WHERE r.trimestre = v_trimestre
    AND r.estado <> 'cancelado';

  -- todos_vencidos: meeting_action_items vencidos y sin completar al corte.
  SELECT COUNT(*)
  INTO v_todos_vencidos
  FROM public.meeting_action_items a
  WHERE a.status NOT IN ('completada', 'cancelada')
    AND a.deadline IS NOT NULL
    AND a.deadline < (v_semana + 7);

  RETURN QUERY
  SELECT 'tickets_abiertos'::text, v_semana, v_tickets_abiertos
  UNION ALL SELECT 'tickets_resueltos_semana'::text, v_semana, v_tickets_resueltos
  UNION ALL SELECT 'primera_respuesta_h'::text, v_semana, v_primera_respuesta_h
  UNION ALL SELECT 'resolucion_dias'::text, v_semana, v_resolucion_dias
  UNION ALL SELECT 'pct_l1'::text, v_semana, v_pct_l1
  UNION ALL SELECT 'backlog_48h'::text, v_semana, v_backlog_48h
  UNION ALL SELECT 'rocks_verde'::text, v_semana, v_rocks_verde
  UNION ALL SELECT 'todos_vencidos'::text, v_semana, v_todos_vencidos;
END;
$function$;

-- ----------------------------------------------------------------------------
-- 4. Bandeja de alertas EOS (salida para push vía Edge Function)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eos_alertas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo text NOT NULL CHECK (tipo IN ('metrica_en_rojo', 'rock_en_riesgo')),
  titulo text NOT NULL,
  mensaje text NOT NULL,
  owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  metrica_id uuid REFERENCES public.eos_scorecard_metricas(id) ON DELETE CASCADE,
  rock_id uuid REFERENCES public.eos_rocks(id) ON DELETE CASCADE,
  semana_inicio date,
  clave_dedupe text NOT NULL,
  enviada_en timestamptz,
  error_envio text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT eos_alertas_clave_dedupe_unique UNIQUE (clave_dedupe)
);

CREATE INDEX IF NOT EXISTS idx_eos_alertas_pendientes
  ON public.eos_alertas (created_at)
  WHERE enviada_en IS NULL;

CREATE INDEX IF NOT EXISTS idx_eos_alertas_owner
  ON public.eos_alertas (owner_id, created_at DESC);

ALTER TABLE public.eos_alertas ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.eos_alertas FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.eos_alertas TO authenticated;

DROP POLICY IF EXISTS "Lectura EOS alertas para autenticados" ON public.eos_alertas;
CREATE POLICY "Lectura EOS alertas para autenticados"
  ON public.eos_alertas FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin/owner gestionan EOS alertas" ON public.eos_alertas;
CREATE POLICY "Admin/owner gestionan EOS alertas"
  ON public.eos_alertas FOR ALL
  TO authenticated
  USING (public.is_admin_user(auth.uid()))
  WITH CHECK (public.is_admin_user(auth.uid()));

-- ----------------------------------------------------------------------------
-- 5. Sincronización de métricas automáticas a eos_scorecard_semanas
--    Autorización: admin/owner autenticado o backend (auth.uid() IS NULL:
--    pg_cron / service_role). Se protege también con GRANT/REVOKE.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.eos_sync_metricas(p_semana date DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_semana date;
  v_metrica record;
  v_valor numeric;
  v_upsert integer := 0;
  v_en_rojo boolean;
BEGIN
  IF (SELECT auth.uid()) IS NOT NULL
     AND NOT public.is_admin_user((SELECT auth.uid())) THEN
    RAISE EXCEPTION 'Solo administradores u owner pueden recalcular las métricas EOS';
  END IF;

  v_semana := date_trunc(
    'week',
    COALESCE(p_semana, (CURRENT_DATE - INTERVAL '7 days')::date)::timestamp
  )::date;

  FOR v_metrica IN
    SELECT id, nombre, meta, direccion, owner_id, clave_automatica
    FROM public.eos_scorecard_metricas
    WHERE fuente = 'auto'
      AND clave_automatica IS NOT NULL
    ORDER BY orden, nombre
  LOOP
    SELECT m.valor
    INTO v_valor
    FROM public.v_eos_metricas_auto(v_semana) m
    WHERE m.clave = v_metrica.clave_automatica;

    IF NOT FOUND THEN
      CONTINUE;
    END IF;

    INSERT INTO public.eos_scorecard_semanas (
      metrica_id, semana_inicio, meta, valor, nota, registrado_por, updated_at
    )
    VALUES (
      v_metrica.id, v_semana, v_metrica.meta, v_valor, 'Cálculo automático',
      (SELECT auth.uid()), now()
    )
    ON CONFLICT (metrica_id, semana_inicio) DO UPDATE
      SET valor = EXCLUDED.valor,
          meta = COALESCE(public.eos_scorecard_semanas.meta, EXCLUDED.meta),
          registrado_por = COALESCE(public.eos_scorecard_semanas.registrado_por, EXCLUDED.registrado_por),
          updated_at = now();

    v_upsert := v_upsert + 1;

    -- Alerta al dueño si la métrica automática queda en rojo y tiene meta.
    v_en_rojo := v_metrica.meta IS NOT NULL
      AND v_valor IS NOT NULL
      AND (
        (v_metrica.direccion = 'mayor_mejor' AND v_valor < v_metrica.meta)
        OR (v_metrica.direccion = 'menor_mejor' AND v_valor > v_metrica.meta)
      );

    IF v_en_rojo THEN
      INSERT INTO public.eos_alertas (
        tipo, titulo, mensaje, owner_id, metrica_id, semana_inicio, clave_dedupe
      )
      VALUES (
        'metrica_en_rojo',
        'Métrica en rojo: ' || v_metrica.nombre,
        'La métrica "' || v_metrica.nombre || '" quedó en rojo en la semana del ' ||
          to_char(v_semana, 'DD/MM/YYYY') || ' (valor ' || v_valor ||
          ' vs. meta ' || v_metrica.meta || ').',
        v_metrica.owner_id,
        v_metrica.id,
        v_semana,
        'metrica:' || v_metrica.id::text || ':' || v_semana::text
      )
      ON CONFLICT (clave_dedupe) DO NOTHING;
    END IF;
  END LOOP;

  RETURN v_upsert;
END;
$function$;

-- ----------------------------------------------------------------------------
-- 6. Trigger de alerta cuando un Rock pasa a 'en_riesgo'
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.eos_alertar_rock_en_riesgo()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.estado IS NOT DISTINCT FROM 'en_riesgo' THEN
      RETURN NEW;
    END IF;
  END IF;

  INSERT INTO public.eos_alertas (
    tipo, titulo, mensaje, owner_id, rock_id, clave_dedupe
  )
  VALUES (
    'rock_en_riesgo',
    'Rock en riesgo: ' || NEW.titulo,
    'El Rock "' || NEW.titulo || '" del trimestre ' || NEW.trimestre ||
      ' pasó a estado en riesgo.',
    NEW.owner_id,
    NEW.id,
    'rock:' || NEW.id::text || ':en_riesgo:' || clock_timestamp()::text
  )
  ON CONFLICT (clave_dedupe) DO NOTHING;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_eos_rocks_alerta_en_riesgo ON public.eos_rocks;
CREATE TRIGGER trg_eos_rocks_alerta_en_riesgo
  AFTER INSERT OR UPDATE OF estado ON public.eos_rocks
  FOR EACH ROW
  WHEN (NEW.estado = 'en_riesgo')
  EXECUTE FUNCTION public.eos_alertar_rock_en_riesgo();

-- ----------------------------------------------------------------------------
-- 7. Privilegios (patrón del proyecto: revocar PUBLIC/anon; grant acotado)
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.v_eos_metricas_auto(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.v_eos_metricas_auto(date) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.eos_sync_metricas(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eos_sync_metricas(date) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.eos_alertar_rock_en_riesgo() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eos_alertar_rock_en_riesgo() TO service_role;

-- ----------------------------------------------------------------------------
-- 8. pg_cron: lunes 08:00 UTC (patrón de migraciones de cron existentes)
-- ----------------------------------------------------------------------------
DO $cron$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'eos-sync-metricas' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;

    PERFORM cron.schedule(
      'eos-sync-metricas',
      '0 8 * * 1',
      'SELECT public.eos_sync_metricas()'
    );

    RAISE NOTICE 'Job pg_cron programado: eos-sync-metricas (lunes 08:00 UTC)';
  ELSE
    RAISE NOTICE 'pg_cron no disponible: invoca SELECT public.eos_sync_metricas() manualmente o por cron externo';
  END IF;
END
$cron$;

-- Envío de alertas pendientes por push: lunes 08:15 UTC, después del sync.
-- Reutiliza los secretos de Vault del resumen ITSM (mismo patrón que
-- 20261214000000_resumen_itsm_cron_vault.sql).
DO $cron_alerts$
DECLARE
  job_rec RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'eos-send-alertas' LOOP
      PERFORM cron.unschedule(job_rec.jobid);
    END LOOP;

    PERFORM cron.schedule(
      'eos-send-alertas',
      '15 8 * * 1',
      $job$
      DO $inner$
      DECLARE
        base_url TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'resumen_itsm_base_url' LIMIT 1);
        anon_key TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'resumen_itsm_anon_key' LIMIT 1);
      BEGIN
        IF base_url IS NULL OR anon_key IS NULL THEN
          RAISE NOTICE 'send-eos-alerts omitido: secretos resumen_itsm_base_url/resumen_itsm_anon_key no encontrados en vault';
          RETURN;
        END IF;
        PERFORM net.http_post(
          url := base_url || '/functions/v1/send-eos-alerts',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || anon_key
          ),
          body := jsonb_build_object('trigger', 'cron', 'time', now())
        );
      END $inner$;
      $job$
    );

    RAISE NOTICE 'Job pg_cron programado: eos-send-alertas (lunes 08:15 UTC)';
  ELSE
    RAISE NOTICE 'pg_cron/pg_net no disponible: invoca send-eos-alerts manualmente o por cron externo';
  END IF;
END
$cron_alerts$;

NOTIFY pgrst, 'reload schema';

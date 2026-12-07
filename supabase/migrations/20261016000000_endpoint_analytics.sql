-- Analítica de endpoints: settings, ponderaciones de riesgo, vistas agregadas e índices.
-- Solo aditivo: no altera tablas existentes. RLS coherente con endpoint_rules
-- (lectura authenticated, escritura solo admin).

-- 1. Umbrales y criterios configurables (solo admin escribe) -----------------
CREATE TABLE IF NOT EXISTS public.endpoint_analytics_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.endpoint_analytics_settings (key, value, description) VALUES
  ('disk_warn_pct', '{"pct": 20}'::jsonb, 'Bajo 20% libre: advertencia'),
  ('disk_crit_pct', '{"pct": 10}'::jsonb, 'Bajo 10% libre: crítico'),
  ('comm_stale_hours', '{"hours": 24}'::jsonb, 'Sin reporte >24h: atrasado'),
  ('comm_offline_hours', '{"hours": 72}'::jsonb, 'Sin reporte >72h: sin comunicación'),
  ('update_age_buckets', '{"buckets": [7, 14, 30]}'::jsonb, 'Intervalos de antigüedad de pendientes en días'),
  ('sec_update_max_age_days', '{"days": 14}'::jsonb, 'Máx. días para update de seguridad sin marcar atraso'),
  ('reboot_max_hours', '{"hours": 72}'::jsonb, 'Máx. horas con reinicio pendiente'),
  ('hw_min_ram_gb', '{"gb": 8}'::jsonb, 'RAM mínima según perfil estándar (criterio configurable, no antigüedad)'),
  ('hw_min_disk_gb', '{"gb": 128}'::jsonb, 'Disco total mínimo según perfil estándar')
ON CONFLICT (key) DO NOTHING;

-- 2. Ponderaciones de la matriz de riesgo (explicable por factor) --------------
CREATE TABLE IF NOT EXISTS public.endpoint_risk_weights (
  factor TEXT PRIMARY KEY,
  weight INT NOT NULL DEFAULT 0 CHECK (weight >= 0 AND weight <= 100),
  threshold_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  label TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'preventivo' CHECK (kind IN ('confirmado', 'preventivo', 'informativo')),
  enabled BOOLEAN NOT NULL DEFAULT true
);

INSERT INTO public.endpoint_risk_weights (factor, weight, threshold_json, label, kind) VALUES
  ('crit_updates', 25, '{"min": 1}', 'Updates críticas pendientes', 'confirmado'),
  ('install_errors', 20, '{"min": 1}', 'Errores recurrentes de instalación', 'confirmado'),
  ('os_eol', 20, '{}', 'SO fuera de soporte', 'confirmado'),
  ('low_disk', 15, '{"pct": 10}', 'Disco bajo (< umbral crítico)', 'preventivo'),
  ('reboot_pending', 5, '{}', 'Reinicio pendiente', 'preventivo'),
  ('offline', 10, '{}', 'Sin comunicación reciente', 'informativo'),
  ('open_alerts', 5, '{"min": 1}', 'Alertas abiertas', 'preventivo')
ON CONFLICT (factor) DO NOTHING;

ALTER TABLE public.endpoint_analytics_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_risk_weights ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "endpoint_analytics_settings_read" ON public.endpoint_analytics_settings;
CREATE POLICY "endpoint_analytics_settings_read" ON public.endpoint_analytics_settings
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "endpoint_analytics_settings_admin" ON public.endpoint_analytics_settings;
CREATE POLICY "endpoint_analytics_settings_admin" ON public.endpoint_analytics_settings
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

DROP POLICY IF EXISTS "endpoint_risk_weights_read" ON public.endpoint_risk_weights;
CREATE POLICY "endpoint_risk_weights_read" ON public.endpoint_risk_weights
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "endpoint_risk_weights_admin" ON public.endpoint_risk_weights;
CREATE POLICY "endpoint_risk_weights_admin" ON public.endpoint_risk_weights
  FOR ALL TO authenticated USING (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  ) WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- 3. Índices para agregaciones (cientos de endpoints + historial creciente) -----
CREATE INDEX IF NOT EXISTS idx_endpoints_analytics_bu_comm
  ON public.endpoints (business_unit_id, comm_status);
CREATE INDEX IF NOT EXISTS idx_endpoints_analytics_seen
  ON public.endpoints (last_seen_at DESC NULLS LAST);
CREATE INDEX IF NOT EXISTS idx_endpoints_analytics_os
  ON public.endpoints (os_name);
CREATE INDEX IF NOT EXISTS idx_endpoint_updates_analytics
  ON public.endpoint_updates (endpoint_id, install_state, detected_at DESC);
CREATE INDEX IF NOT EXISTS idx_endpoint_meas_analytics
  ON public.endpoint_measurements (endpoint_id, measured_at DESC);
CREATE INDEX IF NOT EXISTS idx_endpoint_alerts_analytics
  ON public.endpoint_alerts (endpoint_id, status);

-- 4. Vistas agregadas ----------------------------------------------------------
-- Cobertura: registrados (assets) vs agentes activos vs reportan, por sucursal.
CREATE OR REPLACE VIEW public.v_endpoint_bu_coverage AS
SELECT
  bu.id AS business_unit_id,
  bu.name AS business_unit,
  (SELECT COUNT(*) FROM public.assets a WHERE a.business_unit_id = bu.id) AS activos_registrados,
  COUNT(e.id) FILTER (WHERE e.agent_status = 'active') AS agentes_activos,
  COUNT(e.id) FILTER (WHERE e.agent_status = 'active' AND e.comm_status = 'ok') AS reportan_ok,
  COUNT(e.id) FILTER (WHERE e.agent_status = 'active' AND e.comm_status IN ('stale', 'offline')) AS sin_reporte,
  COUNT(e.id) FILTER (WHERE e.agent_status = 'active' AND e.comm_status = 'never_seen') AS nunca_reportado
FROM public.business_units bu
LEFT JOIN public.endpoints e ON e.business_unit_id = bu.id
GROUP BY bu.id, bu.name;

-- Cumplimiento de actualizaciones por sucursal con denominador documentado:
-- denominador = agentes activos con reporte reciente (ok); el resto va a sin_datos.
CREATE OR REPLACE VIEW public.v_endpoint_compliance AS
SELECT
  COALESCE(bu.name, 'Sin sucursal') AS business_unit,
  COUNT(e.id) FILTER (WHERE e.comm_status = 'ok') AS evaluables,
  COUNT(e.id) FILTER (WHERE e.comm_status = 'ok' AND COALESCE(e.pending_updates_count, 0) = 0) AS cumplen,
  COUNT(e.id) FILTER (WHERE e.comm_status = 'ok' AND COALESCE(e.pending_updates_count, 0) > 0) AS con_pendientes,
  COUNT(e.id) FILTER (WHERE e.comm_status = 'ok' AND COALESCE(e.reboot_pending, false)) AS con_reinicio,
  COUNT(e.id) FILTER (WHERE e.comm_status = 'ok' AND COALESCE(e.failed_updates_count, 0) > 0) AS con_errores,
  COUNT(e.id) FILTER (WHERE e.comm_status <> 'ok' OR e.comm_status IS NULL) AS sin_datos
FROM public.endpoints e
LEFT JOIN public.business_units bu ON bu.id = e.business_unit_id
WHERE e.agent_status = 'active'
GROUP BY bu.name;

-- Antigüedad de pendientes por KB (fecha fiable: published_at si existe, si no detected_at).
CREATE OR REPLACE VIEW public.v_endpoint_updates_age AS
SELECT
  u.kb,
  u.title,
  u.severity,
  u.classification,
  COUNT(DISTINCT u.endpoint_id) AS equipos,
  MIN(COALESCE(u.published_at::timestamptz, u.detected_at)) AS fecha_referencia,
  CASE WHEN MIN(COALESCE(u.published_at::timestamptz, u.detected_at)) IS NULL THEN 'desconocida'
       WHEN BOOL_AND(u.published_at IS NOT NULL) THEN 'publicacion'
       ELSE 'deteccion' END AS fuente_fecha
FROM public.endpoint_updates u
WHERE u.install_state = 'pending'
GROUP BY u.kb, u.title, u.severity, u.classification;

-- Tickets verificados por endpoint (relación fiable: marcador [endpoint:id] o ticket_id de alerta).
CREATE OR REPLACE VIEW public.v_endpoint_ticket_stats AS
SELECT
  e.id AS endpoint_id,
  e.hostname,
  COUNT(DISTINCT t.id) AS tickets_total,
  COUNT(DISTINCT t.id) FILTER (WHERE t.status <> 'cerrado') AS tickets_abiertos,
  COUNT(DISTINCT t.id) FILTER (WHERE t.merged_into IS NULL AND t.status = 'cerrado') AS tickets_cerrados
FROM public.endpoints e
LEFT JOIN public.tickets t ON (
  t.description ILIKE '%[endpoint:' || e.id::text || ']%'
  OR t.id IN (SELECT al.ticket_id FROM public.endpoint_alerts al WHERE al.endpoint_id = e.id AND al.ticket_id IS NOT NULL)
)
GROUP BY e.id, e.hostname;

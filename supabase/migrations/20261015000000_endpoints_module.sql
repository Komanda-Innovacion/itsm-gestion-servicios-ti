-- ============================================================
-- Módulo Gestión de Endpoints (solo lectura/monitoreo v1)
-- Tablas nuevas vinculadas a assets/business_units/tickets.
-- No modifica tablas existentes.
-- ============================================================

-- 1) Endpoints ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id TEXT NOT NULL UNIQUE,
  system_uuid TEXT,
  serial_number TEXT,
  hostname TEXT NOT NULL,
  manufacturer TEXT,
  model TEXT,
  domain_workgroup TEXT,
  os_name TEXT,
  os_edition TEXT,
  os_version TEXT,
  os_build TEXT,
  os_arch TEXT DEFAULT 'x64',
  device_type TEXT NOT NULL DEFAULT 'workstation'
    CHECK (device_type IN ('workstation','laptop','server','pos','other')),
  cpu_model TEXT,
  cpu_cores INT,
  cpu_threads INT,
  ram_total_mb BIGINT,
  ram_free_mb BIGINT,
  bios_manufacturer TEXT,
  bios_version TEXT,
  bios_release_date DATE,
  business_unit_id UUID REFERENCES public.business_units(id) ON DELETE SET NULL,
  location_id UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  asset_id UUID REFERENCES public.assets(id) ON DELETE SET NULL,
  assigned_to TEXT,
  agent_version TEXT,
  agent_status TEXT NOT NULL DEFAULT 'active'
    CHECK (agent_status IN ('active','disabled','revoked','pending_review')),
  comm_status TEXT NOT NULL DEFAULT 'never_seen'
    CHECK (comm_status IN ('ok','stale','offline','never_seen')),
  last_seen_at TIMESTAMPTZ,
  last_boot_at TIMESTAMPTZ,
  last_collection_at TIMESTAMPTZ,
  pending_updates_count INT NOT NULL DEFAULT 0,
  critical_updates_count INT NOT NULL DEFAULT 0,
  failed_updates_count INT NOT NULL DEFAULT 0,
  reboot_pending BOOLEAN NOT NULL DEFAULT FALSE,
  min_free_pct NUMERIC,
  needs_review BOOLEAN NOT NULL DEFAULT FALSE,
  review_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_endpoints_agent_id ON public.endpoints(agent_id);
CREATE INDEX IF NOT EXISTS idx_endpoints_hostname ON public.endpoints(hostname);
CREATE INDEX IF NOT EXISTS idx_endpoints_serial ON public.endpoints(serial_number);
CREATE INDEX IF NOT EXISTS idx_endpoints_system_uuid ON public.endpoints(system_uuid);
CREATE INDEX IF NOT EXISTS idx_endpoints_bu ON public.endpoints(business_unit_id);
CREATE INDEX IF NOT EXISTS idx_endpoints_comm ON public.endpoints(comm_status);
CREATE INDEX IF NOT EXISTS idx_endpoints_last_seen ON public.endpoints(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_endpoints_asset ON public.endpoints(asset_id);

-- 2) Secretos por dispositivo (solo service_role) --------------
CREATE TABLE IF NOT EXISTS public.endpoint_secrets (
  endpoint_id UUID PRIMARY KEY REFERENCES public.endpoints(id) ON DELETE CASCADE,
  secret_hash TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  fail_count INT NOT NULL DEFAULT 0
);

-- Tokens de aprovisionamiento de un solo uso (los crea un admin) --
CREATE TABLE IF NOT EXISTS public.endpoint_enroll_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  business_unit_id UUID REFERENCES public.business_units(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  used_at TIMESTAMPTZ,
  used_by_endpoint UUID REFERENCES public.endpoints(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3) Almacenamiento actual -------------------------------------
CREATE TABLE IF NOT EXISTS public.endpoint_drives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES public.endpoints(id) ON DELETE CASCADE,
  drive_letter TEXT NOT NULL,
  label TEXT,
  total_gb NUMERIC,
  free_gb NUMERIC,
  used_pct NUMERIC,
  drive_type TEXT,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(endpoint_id, drive_letter)
);
CREATE INDEX IF NOT EXISTS idx_drives_endpoint ON public.endpoint_drives(endpoint_id);

-- 4) Actualizaciones --------------------------------------------
CREATE TABLE IF NOT EXISTS public.endpoint_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES public.endpoints(id) ON DELETE CASCADE,
  kb TEXT,
  update_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  classification TEXT,
  severity TEXT,
  published_at DATE,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  install_state TEXT NOT NULL DEFAULT 'pending'
    CHECK (install_state IN ('pending','installed','failed','hidden','unknown')),
  install_error TEXT,
  last_attempt_at TIMESTAMPTZ,
  reboot_required BOOLEAN NOT NULL DEFAULT FALSE,
  installed_at TIMESTAMPTZ,
  UNIQUE(endpoint_id, kb, update_id)
);
CREATE INDEX IF NOT EXISTS idx_updates_endpoint ON public.endpoint_updates(endpoint_id);
CREATE INDEX IF NOT EXISTS idx_updates_state ON public.endpoint_updates(install_state);
CREATE INDEX IF NOT EXISTS idx_updates_kb ON public.endpoint_updates(kb);

CREATE TABLE IF NOT EXISTS public.endpoint_update_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES public.endpoints(id) ON DELETE CASCADE,
  kb TEXT,
  update_id TEXT,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  result TEXT NOT NULL DEFAULT 'detected'
    CHECK (result IN ('detected','installed','failed','error')),
  error_code TEXT,
  error_message TEXT,
  reboot_required BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_attempts_endpoint ON public.endpoint_update_attempts(endpoint_id, attempted_at DESC);

-- 5) Mediciones históricas (solo cambios relevantes) ------------
CREATE TABLE IF NOT EXISTS public.endpoint_measurements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES public.endpoints(id) ON DELETE CASCADE,
  measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind TEXT NOT NULL CHECK (kind IN ('heartbeat','disk','reboot','hardware_change','agent','offline_gap')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_meas_endpoint_time ON public.endpoint_measurements(endpoint_id, measured_at DESC);
CREATE INDEX IF NOT EXISTS idx_meas_kind ON public.endpoint_measurements(kind);

-- 6) Alertas -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.endpoint_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint_id UUID NOT NULL REFERENCES public.endpoints(id) ON DELETE CASCADE,
  rule_code TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'media'
    CHECK (severity IN ('baja','media','alta','critica')),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','acknowledged','resolved')),
  observed_value TEXT,
  threshold_value TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  correlation_key TEXT NOT NULL,
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE SET NULL,
  UNIQUE(correlation_key, status) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX IF NOT EXISTS idx_alerts_endpoint ON public.endpoint_alerts(endpoint_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON public.endpoint_alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_corr ON public.endpoint_alerts(correlation_key);

-- 7) Reglas configurables ----------------------------------------
CREATE TABLE IF NOT EXISTS public.endpoint_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  event_kind TEXT NOT NULL,
  threshold_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  persistence_minutes INT NOT NULL DEFAULT 60,
  device_types TEXT[] NOT NULL DEFAULT '{workstation,laptop,server,pos,other}',
  business_unit_ids UUID[],
  severity TEXT NOT NULL DEFAULT 'media',
  ticket_priority TEXT NOT NULL DEFAULT 'media',
  category_id UUID REFERENCES public.ticket_categories(id) ON DELETE SET NULL,
  assign_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  auto_ticket BOOLEAN NOT NULL DEFAULT FALSE,
  immediate_security BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.endpoint_rules (rule_code, name, description, event_kind, threshold_json, persistence_minutes, severity, ticket_priority, auto_ticket, immediate_security, enabled)
VALUES
  ('LOW_DISK', 'Poco espacio en disco', 'Espacio libre inferior al umbral', 'low_disk', '{"min_free_pct": 10}', 120, 'alta', 'alta', TRUE, FALSE, TRUE),
  ('SEC_UPDATE_OVERDUE', 'Actualización de seguridad vencida', 'KB de seguridad pendiente fuera de plazo', 'sec_update_overdue', '{"max_age_days": 14}', 1440, 'alta', 'alta', TRUE, FALSE, TRUE),
  ('INSTALL_FAIL_REPEAT', 'Fallo de instalación repetido', 'Mismo KB falla N veces', 'install_fail', '{"min_failures": 3}', 0, 'alta', 'alta', TRUE, TRUE, TRUE),
  ('OFFLINE', 'Endpoint sin comunicación', 'Sin reportar durante el periodo', 'offline', '{"offline_hours": 48}', 2880, 'media', 'media', TRUE, FALSE, TRUE),
  ('REBOOT_OVERDUE', 'Reinicio pendiente vencido', 'Reboot pendiente fuera de plazo', 'reboot_pending', '{"max_hours": 72}', 4320, 'media', 'media', TRUE, FALSE, TRUE),
  ('HW_CHANGE', 'Cambio de hardware', 'Requiere validación, solo alerta', 'hw_change', '{}', 0, 'baja', 'baja', FALSE, FALSE, TRUE),
  ('AGENT_OUTDATED', 'Agente desactualizado/detenido', 'Versión menor a la autorizada', 'agent_outdated', '{"min_version": "1.0.0"}', 1440, 'media', 'media', TRUE, FALSE, TRUE)
ON CONFLICT (rule_code) DO NOTHING;

-- 8) Ejecuciones de reglas (auditoría ticket automation) ---------
CREATE TABLE IF NOT EXISTS public.endpoint_rule_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rule_code TEXT NOT NULL,
  endpoint_id UUID REFERENCES public.endpoints(id) ON DELETE SET NULL,
  condition_summary TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('alert_opened','alert_updated','ticket_created','ticket_updated','ticket_resolved','skipped_dedup','error')),
  ticket_id UUID REFERENCES public.tickets(id) ON DELETE SET NULL,
  detail TEXT,
  success BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_exec_time ON public.endpoint_rule_executions(executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_exec_rule ON public.endpoint_rule_executions(rule_code);

-- 9) Versiones autorizadas del agente -----------------------------
CREATE TABLE IF NOT EXISTS public.endpoint_agent_releases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL UNIQUE,
  min_supported BOOLEAN NOT NULL DEFAULT TRUE,
  download_url TEXT,
  checksum_sha256 TEXT,
  notes TEXT,
  released_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO public.endpoint_agent_releases (version, min_supported, notes)
VALUES ('1.0.0', TRUE, 'Versión inicial PowerShell + Scheduled Task (solo lectura)')
ON CONFLICT (version) DO NOTHING;

-- 10) updated_at trigger ------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_endpoints_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END $$;

DROP TRIGGER IF EXISTS trg_endpoints_touch ON public.endpoints;
CREATE TRIGGER trg_endpoints_touch BEFORE UPDATE ON public.endpoints
FOR EACH ROW EXECUTE FUNCTION public.touch_endpoints_updated_at();

DROP TRIGGER IF EXISTS trg_rules_touch ON public.endpoint_rules;
CREATE TRIGGER trg_rules_touch BEFORE UPDATE ON public.endpoint_rules
FOR EACH ROW EXECUTE FUNCTION public.touch_endpoints_updated_at();

-- 11) RLS -----------------------------------------------------------
ALTER TABLE public.endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_drives ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_update_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_measurements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_rule_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_agent_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.endpoint_enroll_tokens ENABLE ROW LEVEL SECURITY;

-- Lectura: usuarios autenticados (las policies finas por rol se aplican en la app;
-- service_role de Edge Functions bypasea RLS para ingesta del agente).
DROP POLICY IF EXISTS "endpoints_read_auth" ON public.endpoints;
CREATE POLICY "endpoints_read_auth" ON public.endpoints FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "drives_read_auth" ON public.endpoint_drives;
CREATE POLICY "drives_read_auth" ON public.endpoint_drives FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "updates_read_auth" ON public.endpoint_updates;
CREATE POLICY "updates_read_auth" ON public.endpoint_updates FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "attempts_read_auth" ON public.endpoint_update_attempts;
CREATE POLICY "attempts_read_auth" ON public.endpoint_update_attempts FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "meas_read_auth" ON public.endpoint_measurements;
CREATE POLICY "meas_read_auth" ON public.endpoint_measurements FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "alerts_read_auth" ON public.endpoint_alerts;
CREATE POLICY "alerts_read_auth" ON public.endpoint_alerts FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "rules_read_auth" ON public.endpoint_rules;
CREATE POLICY "rules_read_auth" ON public.endpoint_rules FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "exec_read_auth" ON public.endpoint_rule_executions;
CREATE POLICY "exec_read_auth" ON public.endpoint_rule_executions FOR SELECT TO authenticated USING (TRUE);
DROP POLICY IF EXISTS "releases_read_auth" ON public.endpoint_agent_releases;
CREATE POLICY "releases_read_auth" ON public.endpoint_agent_releases FOR SELECT TO authenticated USING (TRUE);

-- Sin policies de INSERT/UPDATE/DELETE para anon/authenticated en secrets/tokens:
-- solo service_role (Edge Functions) los toca. La app gestiona endpoints vía
-- service_role indirecto (Edge Functions admin) o futuras policies de admin.

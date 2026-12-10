-- ============================================================================
-- FASE 1: Modelo B2B Multi-Sucursal con Pólizas de Servicio y SLA Automático
-- ============================================================================
-- Migración que normaliza la arquitectura en entidades relacionales:
--   policy_plans (catálogo dinámico de niveles)
--   accounts (corporativos/razón social)
--   branches (sucursales/unidades de negocio)
--   service_policies (pólizas SLA por sucursal)
--   contacts (refactor de helpdesk_clients: usuarios solicitantes)
--   contact_branches (N:M contactos ↔ sucursales)
--   tickets (campos nuevos: contact_id, branch_id, policy_tier_snapshot,
--            calculated_priority, sla_due_at, requires_admin_clearance)
-- Incluye migración segura de datos legacy y RPC de priorización.
-- ============================================================================

-- 0. Extensiones y utilidades
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";  -- requerido para EXCLUDE con daterange

-- Función helper para updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. CATÁLOGO DINÁMICO DE PLANES DE PÓLIZA (policy_plans)
-- ============================================================================
CREATE TABLE public.policy_plans (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,                    -- ej: 'vip_24_7', 'pro', 'standard', 'warranty', 'none'
    name TEXT NOT NULL,                           -- ej: 'VIP 24/7', 'Profesional', 'Estándar', 'Garantía', 'Sin póliza'
    description TEXT,
    priority_weight INT NOT NULL DEFAULT 10,      -- peso para ordenación cola (VIP=100, PRO=75, STD=50, NONE=10)
    sla_response_minutes INT NOT NULL DEFAULT 480, -- SLA respuesta por defecto (8h)
    sla_resolution_hours INT NOT NULL DEFAULT 24,  -- SLA resolución por defecto
    color_hex TEXT DEFAULT '#6B7280',             -- color para badge UI
    icon_name TEXT,                               -- nombre icono lucide (opcional)
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed inicial de planes estándar
INSERT INTO public.policy_plans (code, name, description, priority_weight, sla_response_minutes, sla_resolution_hours, color_hex, icon_name, sort_order) VALUES
    ('vip_24_7',   'VIP 24/7',       'Cobertura 24/7 con respuesta en 15 min',     100,  15,  4,  '#EF4444', 'shield-check', 1),
    ('pro',        'Profesional',    'Horario laboral, respuesta en 1 hora',        75,  60,  8,  '#3B82F6', 'briefcase',    2),
    ('standard',   'Estándar',       'Horario laboral, respuesta en 4 horas',       50, 240, 24,  '#10B981', 'clock',        3),
    ('warranty',   'Garantía',       'Solo incidencias de garantía, 8h respuesta',  25, 480, 48,  '#F59E0B', 'hard-hat',     4),
    ('none',       'Sin póliza',     'Sin cobertura contractual, mejor esfuerzo',   10, 960, 72,  '#9CA3AF', 'minus-circle', 5)
ON CONFLICT (code) DO NOTHING;

-- Trigger updated_at
CREATE TRIGGER update_policy_plans_updated_at
BEFORE UPDATE ON public.policy_plans
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS
ALTER TABLE public.policy_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view active policy plans"
    ON public.policy_plans FOR SELECT
    TO authenticated
    USING (is_active = TRUE);

CREATE POLICY "Admins can manage policy plans"
    ON public.policy_plans FOR ALL
    TO authenticated
    USING (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    );

-- ============================================================================
-- 2. CUENTAS / CORPORATIVOS (accounts)
-- ============================================================================
CREATE TYPE public.account_financial_status AS ENUM ('active', 'delinquent', 'suspended');

CREATE TABLE public.accounts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    commercial_name TEXT NOT NULL,                -- Nombre comercial
    legal_name TEXT,                              -- Razón social
    rfc TEXT,                                     -- RFC (México) / NIF (otros)
    financial_status public.account_financial_status NOT NULL DEFAULT 'active',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_accounts_commercial_name ON public.accounts (commercial_name);
CREATE INDEX idx_accounts_rfc ON public.accounts (rfc);
CREATE INDEX idx_accounts_financial_status ON public.accounts (financial_status);

CREATE TRIGGER update_accounts_updated_at
BEFORE UPDATE ON public.accounts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view accounts"
    ON public.accounts FOR SELECT
    TO authenticated
    USING (TRUE);

CREATE POLICY "Admins can manage accounts"
    ON public.accounts FOR ALL
    TO authenticated
    USING (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    );

-- ============================================================================
-- 3. SUCURSALES / UNIDADES DE NEGOCIO (branches)
-- ============================================================================
CREATE TYPE public.branch_operational_status AS ENUM ('implementation', 'production', 'inactive');

CREATE TABLE public.branches (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    name TEXT NOT NULL,                           -- Nombre de la sucursal
    timezone TEXT NOT NULL DEFAULT 'America/Mexico_City',
    operational_status public.branch_operational_status NOT NULL DEFAULT 'implementation',
    address TEXT,
    phone TEXT,
    email TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_branches_account_id ON public.branches (account_id);
CREATE INDEX idx_branches_operational_status ON public.branches (operational_status);

CREATE TRIGGER update_branches_updated_at
BEFORE UPDATE ON public.branches
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view branches"
    ON public.branches FOR SELECT
    TO authenticated
    USING (TRUE);

CREATE POLICY "Admins can manage branches"
    ON public.branches FOR ALL
    TO authenticated
    USING (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    );

-- ============================================================================
-- 4. PÓLIZAS DE SERVICIO / CONTRATOS SLA (service_policies)
-- ============================================================================
CREATE TYPE public.policy_status AS ENUM ('active', 'expired', 'pending_renewal');

CREATE TABLE public.service_policies (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    policy_plan_id UUID NOT NULL REFERENCES public.policy_plans(id) ON DELETE RESTRICT,
    start_date DATE NOT NULL DEFAULT CURRENT_DATE,
    end_date DATE,                                -- NULL = indefinida
    status public.policy_status NOT NULL DEFAULT 'pending_renewal',
    auto_renew BOOLEAN NOT NULL DEFAULT FALSE,
    contract_reference TEXT,                      -- Nº contrato / orden de compra
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- Una sola póliza activa por sucursal a la vez (parcial: solo si status = 'active')
    CONSTRAINT unique_active_policy_per_branch
        EXCLUDE USING gist (
            branch_id WITH =,
            daterange(start_date, COALESCE(end_date, 'infinity'::DATE), '[]') WITH &&
        ) WHERE (status = 'active')
);

CREATE INDEX idx_service_policies_branch_id ON public.service_policies (branch_id);
CREATE INDEX idx_service_policies_policy_plan_id ON public.service_policies (policy_plan_id);
CREATE INDEX idx_service_policies_status ON public.service_policies (status);
CREATE INDEX idx_service_policies_end_date ON public.service_policies (end_date) WHERE end_date IS NOT NULL;

CREATE TRIGGER update_service_policies_updated_at
BEFORE UPDATE ON public.service_policies
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Función para calcular status dinámico basado en fechas
CREATE OR REPLACE FUNCTION public.compute_policy_status(
    p_status public.policy_status,
    p_start_date DATE,
    p_end_date DATE
)
RETURNS public.policy_status
LANGUAGE sql
IMMUTABLE
AS $$
    SELECT CASE
        WHEN p_end_date IS NOT NULL AND p_end_date < CURRENT_DATE THEN 'expired'::public.policy_status
        WHEN p_start_date > CURRENT_DATE THEN 'pending_renewal'::public.policy_status
        ELSE p_status
    END;
$$;

-- Trigger para actualizar status automáticamente antes de INSERT/UPDATE
CREATE OR REPLACE FUNCTION public.trigger_update_policy_status()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.status := public.compute_policy_status(NEW.status, NEW.start_date, NEW.end_date);
    RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_service_policies_status
BEFORE INSERT OR UPDATE ON public.service_policies
FOR EACH ROW EXECUTE FUNCTION public.trigger_update_policy_status();

-- Vista para obtener póliza vigente de una sucursal (con plan expandido)
CREATE OR REPLACE VIEW public.v_active_branch_policy AS
SELECT
    sp.id AS policy_id,
    sp.branch_id,
    b.name AS branch_name,
    b.account_id,
    a.commercial_name AS account_name,
    sp.policy_plan_id,
    pp.code AS policy_tier,
    pp.name AS policy_name,
    pp.priority_weight,
    pp.sla_response_minutes,
    pp.sla_resolution_hours,
    pp.color_hex,
    pp.icon_name,
    sp.start_date,
    sp.end_date,
    sp.status,
    sp.contract_reference,
    -- Flags calculados
    (sp.end_date IS NOT NULL AND sp.end_date < CURRENT_DATE) AS is_expired,
    (a.financial_status = 'delinquent') AS account_is_delinquent
FROM public.service_policies sp
JOIN public.branches b ON b.id = sp.branch_id
JOIN public.accounts a ON a.id = b.account_id
JOIN public.policy_plans pp ON pp.id = sp.policy_plan_id
WHERE sp.status = 'active'
  AND pp.is_active = TRUE
  AND b.operational_status = 'production';

-- RLS
ALTER TABLE public.service_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view service policies"
    ON public.service_policies FOR SELECT
    TO authenticated
    USING (TRUE);

CREATE POLICY "Admins can manage service policies"
    ON public.service_policies FOR ALL
    TO authenticated
    USING (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    );

-- ============================================================================
-- 5. CONTACTOS / USUARIOS SOLICITANTES (contacts) - Refactor de helpdesk_clients
-- ============================================================================
CREATE TYPE public.contact_role AS ENUM ('operator', 'manager', 'corporate', 'billing_approver');

CREATE TABLE public.contacts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    role public.contact_role NOT NULL DEFAULT 'operator',
    all_branches_access BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_contacts_account_email ON public.contacts (account_id, email) WHERE email IS NOT NULL;
CREATE INDEX idx_contacts_account_id ON public.contacts (account_id);
CREATE INDEX idx_contacts_email ON public.contacts (email);

CREATE TRIGGER update_contacts_updated_at
BEFORE UPDATE ON public.contacts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view active contacts"
    ON public.contacts FOR SELECT
    TO authenticated
    USING (is_active = TRUE);

CREATE POLICY "Admins can manage contacts"
    ON public.contacts FOR ALL
    TO authenticated
    USING (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    );

-- ============================================================================
-- 6. TABLA PIVOTE N:M contact_branches
-- ============================================================================
CREATE TABLE public.contact_branches (
    contact_id UUID NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (contact_id, branch_id)
);

CREATE INDEX idx_contact_branches_branch_id ON public.contact_branches (branch_id);

-- RLS
ALTER TABLE public.contact_branches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view contact_branches"
    ON public.contact_branches FOR SELECT
    TO authenticated
    USING (TRUE);

CREATE POLICY "Admins can manage contact_branches"
    ON public.contact_branches FOR ALL
    TO authenticated
    USING (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    )
    WITH CHECK (
        EXISTS (SELECT 1 FROM auth.users WHERE id = auth.uid() AND email = 'admin@ejemplo.com')
    );

-- ============================================================================
-- 7. ACTUALIZACIÓN DE TABLA TICKETS
-- ============================================================================
-- Nuevos campos para trazabilidad de SLA y prioridad calculada
ALTER TABLE public.tickets
    ADD COLUMN IF NOT EXISTS contact_id UUID REFERENCES public.contacts(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS policy_tier_snapshot TEXT,          -- code del plan al crear ticket (ej: 'vip_24_7')
    ADD COLUMN IF NOT EXISTS calculated_priority TEXT,           -- P1_CRITICAL, P2_HIGH, P3_MEDIUM, P4_LOW
    ADD COLUMN IF NOT EXISTS sla_due_at TIMESTAMPTZ,             -- fecha/hora límite primera respuesta
    ADD COLUMN IF NOT EXISTS requires_admin_clearance BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS incident_severity TEXT;             -- 'critical', 'high', 'medium', 'low'

-- Índices para consultas de cola priorizada
CREATE INDEX IF NOT EXISTS idx_tickets_branch_id ON public.tickets (branch_id);
CREATE INDEX IF NOT EXISTS idx_tickets_contact_id ON public.tickets (contact_id);
CREATE INDEX IF NOT EXISTS idx_tickets_calculated_priority ON public.tickets (calculated_priority);
CREATE INDEX IF NOT EXISTS idx_tickets_sla_due_at ON public.tickets (sla_due_at) WHERE sla_due_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_tickets_requires_admin_clearance ON public.tickets (requires_admin_clearance) WHERE requires_admin_clearance = TRUE;

-- ============================================================================
-- 8. MIGRACIÓN DE DATOS LEGACY (business_units → accounts + branches, helpdesk_clients → contacts)
-- ============================================================================
-- Paso 8.1: Crear accounts a partir de business_units existentes
INSERT INTO public.accounts (id, commercial_name, legal_name, financial_status, created_at, updated_at)
SELECT
    bu.id,
    bu.name,
    bu.name,                          -- legal_name = name por defecto
    'active'::public.account_financial_status,
    bu.created_at,
    bu.updated_at
FROM public.business_units bu
WHERE NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = bu.id)
ON CONFLICT (id) DO NOTHING;

-- Paso 8.2: Crear branches a partir de business_units (1:1 inicial)
INSERT INTO public.branches (id, account_id, name, timezone, operational_status, created_at, updated_at)
SELECT
    bu.id,
    bu.id,                            -- account_id = mismo id (migración 1:1)
    bu.name,
    'America/Mexico_City',
    'production'::public.branch_operational_status,
    bu.created_at,
    bu.updated_at
FROM public.business_units bu
WHERE NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.id = bu.id)
ON CONFLICT (id) DO NOTHING;

-- Paso 8.3: Asignar plan DEFAULT 'standard' a todas las branches migradas
INSERT INTO public.service_policies (branch_id, policy_plan_id, start_date, status, created_at, updated_at)
SELECT
    b.id,
    pp.id,
    CURRENT_DATE,
    'active'::public.policy_status,
    NOW(),
    NOW()
FROM public.branches b
CROSS JOIN public.policy_plans pp
WHERE pp.code = 'standard'
  AND NOT EXISTS (
      SELECT 1 FROM public.service_policies sp WHERE sp.branch_id = b.id
  );

-- Paso 8.4: Migrar helpdesk_clients → contacts
INSERT INTO public.contacts (id, account_id, full_name, email, phone, role, all_branches_access, is_active, created_at, updated_at)
SELECT
    hc.id,
    COALESCE(hc.business_unit_id, (SELECT id FROM public.accounts ORDER BY created_at LIMIT 1)), -- fallback a primera account
    hc.full_name,
    hc.email,
    hc.phone,
    'operator'::public.contact_role,
    COALESCE(hc.has_global_asset_access, FALSE),
    TRUE,
    hc.created_at,
    hc.updated_at
FROM public.helpdesk_clients hc
WHERE NOT EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = hc.id)
ON CONFLICT (id) DO NOTHING;

-- Paso 8.5: Poblar contact_branches para clientes con business_unit_id
INSERT INTO public.contact_branches (contact_id, branch_id, created_at)
SELECT
    c.id,
    c.account_id,                     -- branch_id = account_id (migración 1:1)
    NOW()
FROM public.contacts c
WHERE c.account_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM public.contact_branches cb WHERE cb.contact_id = c.id AND cb.branch_id = c.account_id
  );

-- Paso 8.6: Actualizar tickets existentes con contact_id, branch_id y snapshot de póliza
UPDATE public.tickets t
SET
    contact_id = t.client_id,
    branch_id = hc.business_unit_id,
    policy_tier_snapshot = COALESCE((
        SELECT pp.code
        FROM public.service_policies sp
        JOIN public.policy_plans pp ON pp.id = sp.policy_plan_id
        WHERE sp.branch_id = hc.business_unit_id
          AND sp.status = 'active'
        ORDER BY sp.start_date DESC
        LIMIT 1
    ), 'standard'),
    calculated_priority = CASE
        WHEN t.priority = 'critica' THEN 'P1_CRITICAL'
        WHEN t.priority = 'alta'    THEN 'P2_HIGH'
        WHEN t.priority = 'media'   THEN 'P3_MEDIUM'
        ELSE 'P4_LOW'
    END,
    requires_admin_clearance = FALSE
FROM public.helpdesk_clients hc
WHERE t.client_id = hc.id
  AND t.contact_id IS NULL;

-- Paso 8.7: Calcular sla_due_at para tickets abiertos/pendientes basado en policy_tier_snapshot
UPDATE public.tickets t
SET sla_due_at = t.created_at + (
    SELECT pp.sla_response_minutes * INTERVAL '1 minute'
    FROM public.policy_plans pp
    WHERE pp.code = t.policy_tier_snapshot
    LIMIT 1
)
WHERE t.sla_due_at IS NULL
  AND t.status IN ('nuevo', 'abierto', 'pendiente')
  AND t.policy_tier_snapshot IS NOT NULL;

-- ============================================================================
-- 9. FUNCIÓN RPC: calculate_ticket_priority(branch_id, incident_severity)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.calculate_ticket_priority(
    p_branch_id UUID,
    p_incident_severity TEXT DEFAULT 'medium'  -- 'critical', 'high', 'medium', 'low'
)
RETURNS TABLE (
    calculated_priority TEXT,          -- 'P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM', 'P4_LOW'
    priority_weight INT,               -- peso numérico para ordenación
    sla_due_at TIMESTAMPTZ,            -- fecha/hora límite primera respuesta
    requires_admin_clearance BOOLEAN,  -- true si póliza vencida o cuenta morosa
    policy_tier TEXT,                  -- code del plan (ej: 'vip_24_7')
    policy_name TEXT,                  -- nombre legible
    policy_color_hex TEXT,
    policy_icon_name TEXT,
    account_is_delinquent BOOLEAN,
    policy_is_expired BOOLEAN,
    branch_name TEXT,
    account_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_policy RECORD;
    v_severity_weight INT;
    v_final_weight INT;
    v_priority TEXT;
    v_sla_minutes INT;
    v_now TIMESTAMPTZ := NOW();
BEGIN
    -- 1. Obtener póliza vigente de la sucursal (con account y plan)
    SELECT
        sp.id,
        sp.branch_id,
        b.name AS branch_name,
        b.account_id,
        a.commercial_name AS account_name,
        a.financial_status,
        sp.policy_plan_id,
        pp.code AS policy_tier,
        pp.name AS policy_name,
        pp.priority_weight,
        pp.sla_response_minutes,
        pp.color_hex,
        pp.icon_name,
        sp.start_date,
        sp.end_date,
        sp.status,
        (sp.end_date IS NOT NULL AND sp.end_date < CURRENT_DATE) AS is_expired
    INTO v_policy
    FROM public.service_policies sp
    JOIN public.branches b ON b.id = sp.branch_id
    JOIN public.accounts a ON a.id = b.account_id
    JOIN public.policy_plans pp ON pp.id = sp.policy_plan_id
    WHERE sp.branch_id = p_branch_id
      AND sp.status = 'active'
      AND pp.is_active = TRUE
      AND b.operational_status = 'production'
    ORDER BY sp.start_date DESC
    LIMIT 1;

    -- 2. Si no hay póliza activa → plan 'none' por defecto
    IF NOT FOUND THEN
        SELECT pp.code, pp.name, pp.priority_weight, pp.sla_response_minutes, pp.color_hex, pp.icon_name
        INTO v_policy.policy_tier, v_policy.policy_name, v_policy.priority_weight, v_policy.sla_response_minutes, v_policy.color_hex, v_policy.icon_name
        FROM public.policy_plans pp
        WHERE pp.code = 'none'
        LIMIT 1;

        v_policy.account_is_delinquent := FALSE;
        v_policy.is_expired := FALSE;
        v_policy.branch_name := (SELECT name FROM public.branches WHERE id = p_branch_id);
        v_policy.account_name := (SELECT a.commercial_name FROM public.branches b JOIN public.accounts a ON a.id = b.account_id WHERE b.id = p_branch_id);
    END IF;

    -- 3. Determinar flags de bloqueo administrativo
    v_policy.account_is_delinquent := (v_policy.financial_status = 'delinquent');
    v_policy.policy_is_expired := v_policy.is_expired;

    -- 4. Mapear severidad a peso
    v_severity_weight := CASE p_incident_severity
        WHEN 'critical' THEN 100
        WHEN 'high'     THEN 75
        WHEN 'medium'   THEN 50
        WHEN 'low'      THEN 25
        ELSE 50
    END;

    -- 5. Calcular prioridad final
    IF v_policy.account_is_delinquent OR v_policy.policy_is_expired THEN
        -- Bloqueo administrativo: prioridad baja y flag
        v_priority := 'P4_LOW';
        v_final_weight := 1;
        v_sla_minutes := 1440; -- 24h mejor esfuerzo
        requires_admin_clearance := TRUE;
    ELSE
        -- Cruce peso póliza × severidad
        v_final_weight := (v_policy.priority_weight * v_severity_weight) / 100;

        IF v_final_weight >= 80 THEN v_priority := 'P1_CRITICAL';
        ELSIF v_final_weight >= 55 THEN v_priority := 'P2_HIGH';
        ELSIF v_final_weight >= 30 THEN v_priority := 'P3_MEDIUM';
        ELSE v_priority := 'P4_LOW';
        END IF;

        v_sla_minutes := v_policy.sla_response_minutes;
        requires_admin_clearance := FALSE;
    END IF;

    -- 6. Calcular SLA due_at (respetando timezone de la branch en futuro)
    sla_due_at := v_now + (v_sla_minutes || ' minutes')::INTERVAL;

    -- 7. Retornar resultado
    RETURN QUERY SELECT
        v_priority,
        v_final_weight,
        sla_due_at,
        requires_admin_clearance,
        v_policy.policy_tier,
        v_policy.policy_name,
        v_policy.color_hex,
        v_policy.icon_name,
        v_policy.account_is_delinquent,
        v_policy.policy_is_expired,
        v_policy.branch_name,
        v_policy.account_name;
END;
$$;

-- Grant para uso desde cliente (anon/authenticated)
GRANT EXECUTE ON FUNCTION public.calculate_ticket_priority(UUID, TEXT) TO authenticated, anon;

-- ============================================================================
-- 10. FUNCIÓN HELPER: Obtener sucursales accesibles por un contacto
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_contact_accessible_branches(p_contact_id UUID)
RETURNS TABLE (
    branch_id UUID,
    branch_name TEXT,
    account_id UUID,
    account_name TEXT,
    policy_tier TEXT,
    policy_name TEXT,
    policy_color_hex TEXT,
    policy_icon_name TEXT,
    policy_priority_weight INT,
    policy_sla_response_minutes INT,
    policy_status TEXT,
    is_expired BOOLEAN,
    account_is_delinquent BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        b.id,
        b.name,
        b.account_id,
        a.commercial_name,
        pp.code,
        pp.name,
        pp.color_hex,
        pp.icon_name,
        pp.priority_weight,
        pp.sla_response_minutes,
        sp.status,
        (sp.end_date IS NOT NULL AND sp.end_date < CURRENT_DATE),
        (a.financial_status = 'delinquent')
    FROM public.branches b
    JOIN public.accounts a ON a.id = b.account_id
    LEFT JOIN public.service_policies sp ON sp.branch_id = b.id AND sp.status = 'active'
    LEFT JOIN public.policy_plans pp ON pp.id = sp.policy_plan_id AND pp.is_active = TRUE
    WHERE b.operational_status = 'production'
      AND (
          -- Contacto tiene acceso a todas las sucursales de la cuenta
          EXISTS (SELECT 1 FROM public.contacts c WHERE c.id = p_contact_id AND c.all_branches_access = TRUE AND c.account_id = b.account_id)
          OR
          -- O acceso explícito via tabla pivote
          EXISTS (SELECT 1 FROM public.contact_branches cb WHERE cb.contact_id = p_contact_id AND cb.branch_id = b.id)
      )
    ORDER BY a.commercial_name, b.name;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_contact_accessible_branches(UUID) TO authenticated, anon;

-- ============================================================================
-- 11. TRIGGER PARA AUTO-ACTUALIZAR STATUS DE PÓLIZAS (cron job opcional)
-- ============================================================================
-- Función para expirar pólizas vencidas (ejecutar via pg_cron o scheduled job)
CREATE OR REPLACE FUNCTION public.expire_overdue_policies()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    UPDATE public.service_policies
    SET status = 'expired',
        updated_at = NOW()
    WHERE status = 'active'
      AND end_date IS NOT NULL
      AND end_date < CURRENT_DATE;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$$;

-- ============================================================================
-- 12. VISTA UNIFICADA PARA COLAS DE TICKETS PRIORIZADAS
-- ============================================================================
CREATE OR REPLACE VIEW public.v_tickets_prioritized_queue AS
SELECT
    t.id,
    t.ticket_number,
    t.title,
    t.description,
    t.status,
    t.priority AS manual_priority,
    t.calculated_priority,
    t.sla_due_at,
    t.requires_admin_clearance,
    t.incident_severity,
    t.policy_tier_snapshot,
    t.created_at,
    t.updated_at,
    t.client_id,
    t.contact_id,
    t.branch_id,
    t.category_id,
    t.assigned_to,
    -- Datos de contacto
    c.full_name AS contact_name,
    c.email AS contact_email,
    c.phone AS contact_phone,
    c.role AS contact_role,
    -- Datos de sucursal
    b.name AS branch_name,
    b.timezone AS branch_timezone,
    -- Datos de cuenta
    a.commercial_name AS account_name,
    a.financial_status AS account_financial_status,
    -- Datos de póliza (snapshot)
    pp.name AS policy_name,
    pp.color_hex AS policy_color,
    pp.icon_name AS policy_icon,
    pp.priority_weight AS policy_weight,
    -- Ordenación: prioridad calculada (P1>P2>P3>P4) + SLA vencimiento + fecha creación
    CASE t.calculated_priority
        WHEN 'P1_CRITICAL' THEN 1
        WHEN 'P2_HIGH'     THEN 2
        WHEN 'P3_MEDIUM'   THEN 3
        WHEN 'P4_LOW'      THEN 4
        ELSE 5
    END AS priority_sort,
    -- Flag SLA vencido
    (t.sla_due_at IS NOT NULL AND t.sla_due_at < NOW()) AS sla_overdue
FROM public.tickets t
LEFT JOIN public.contacts c ON c.id = t.contact_id
LEFT JOIN public.branches b ON b.id = t.branch_id
LEFT JOIN public.accounts a ON a.id = b.account_id
LEFT JOIN public.policy_plans pp ON pp.code = t.policy_tier_snapshot
WHERE t.status IN ('nuevo', 'abierto', 'pendiente')
ORDER BY
    priority_sort ASC,
    sla_overdue DESC,                    -- SLA vencidos primero
    t.sla_due_at ASC NULLS LAST,         -- Más urgentes primero
    t.created_at ASC;                    -- FIFO dentro de misma prioridad

-- ============================================================================
-- 13. POLÍTICAS RLS ADICIONALES PARA TICKETS (actualización)
-- ============================================================================
-- Los tickets ya tienen RLS; aseguramos que los nuevos campos sean visibles
-- (Las políticas existentes en 20251113192850_5d9b5b24-8c49-465e-a7c7-4ec7c48f3b8a.sql cubren SELECT/ALL para admins)

-- ============================================================================
-- FIN DE MIGRACIÓN
-- ============================================================================
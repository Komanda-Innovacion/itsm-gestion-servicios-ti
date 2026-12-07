-- Migration: Sistema de Transferencia de Activos
-- Rastrea movimientos de equipos entre unidades de negocio con flujo de aprobación,
-- urgencias operativas, timeline, evidencia y auditoría.

-- ============================================================
-- 1. ENUMS
-- ============================================================
DO $$ BEGIN
    CREATE TYPE transfer_type AS ENUM (
        'URGENCIA_OPERATIVA', 'REUBICACION_PLANEADA', 'BAJA_Y_REMPLAZO',
        'PRESTAMO_TEMPORAL', 'REESTRUCTURACION', 'OTRO'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE transfer_status AS ENUM (
        'SOLICITADA', 'PENDIENTE_APROBACION', 'APROBADA', 'RECHAZADA',
        'EN_TRANSITO', 'COMPLETADA', 'CANCELADA', 'ESCALADA'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE urgency_level AS ENUM ('NORMAL', 'ALTA', 'CRITICA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE approval_role AS ENUM ('ORIGEN', 'DESTINO', 'SUPER_ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE approval_decision AS ENUM ('APROBADA', 'RECHAZADA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================
-- 2. TABLA PRINCIPAL: asset_transfers
-- ============================================================
CREATE TABLE IF NOT EXISTS public.asset_transfers (
    id                          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_number             VARCHAR(30) UNIQUE NOT NULL,
    asset_id                    UUID NOT NULL REFERENCES public.assets(id) ON DELETE RESTRICT,
    asset_description           VARCHAR(255) NOT NULL,
    from_business_unit_id       UUID REFERENCES public.business_units(id) ON DELETE RESTRICT,
    from_business_unit_name     VARCHAR(150) NOT NULL,
    from_location               VARCHAR(255),
    from_custodian_id           UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    from_custodian_name         VARCHAR(150),
    to_business_unit_id         UUID NOT NULL REFERENCES public.business_units(id) ON DELETE RESTRICT,
    to_business_unit_name       VARCHAR(150) NOT NULL,
    to_location                 VARCHAR(255) NOT NULL,
    to_custodian_id             UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    to_custodian_name           VARCHAR(150),
    transfer_type               transfer_type NOT NULL,
    reason                      TEXT NOT NULL,
    urgency_level               urgency_level NOT NULL DEFAULT 'NORMAL',
    request_date                TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    effective_date              TIMESTAMPTZ(6),
    expected_return_date        TIMESTAMPTZ(6),
    status                      transfer_status NOT NULL DEFAULT 'SOLICITADA',
    required_approvals          SMALLINT NOT NULL DEFAULT 1,
    approvals_count             SMALLINT NOT NULL DEFAULT 0,
    requested_by                UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    requested_by_name           VARCHAR(100) NOT NULL,
    approved_by                 UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    approved_by_name            VARCHAR(100),
    approval_date               TIMESTAMPTZ(6),
    approval_comments           TEXT,
    executed_by                 UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    completed_by                UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    completed_date              TIMESTAMPTZ(6),
    canceled_by                 UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    cancel_reason               TEXT,
    related_ticket_id           UUID REFERENCES public.tickets(id) ON DELETE SET NULL,
    related_purchase_id         UUID REFERENCES public.purchases(id) ON DELETE SET NULL,
    evidence_files              JSONB NOT NULL DEFAULT '[]'::jsonb,
    additional_notes            TEXT,
    created_at                  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transfers_asset ON public.asset_transfers(asset_id);
CREATE INDEX IF NOT EXISTS idx_transfers_status ON public.asset_transfers(status);
CREATE INDEX IF NOT EXISTS idx_transfers_from_unit ON public.asset_transfers(from_business_unit_id);
CREATE INDEX IF NOT EXISTS idx_transfers_to_unit ON public.asset_transfers(to_business_unit_id);
CREATE INDEX IF NOT EXISTS idx_transfers_request_date ON public.asset_transfers(request_date);
CREATE INDEX IF NOT EXISTS idx_transfers_urgency ON public.asset_transfers(urgency_level);
CREATE INDEX IF NOT EXISTS idx_transfers_requested_by ON public.asset_transfers(requested_by);

-- Trigger para mantener updated_at
CREATE OR REPLACE FUNCTION public.set_transfer_updated_at()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_transfers_updated_at ON public.asset_transfers;
CREATE TRIGGER trg_transfers_updated_at
BEFORE UPDATE ON public.asset_transfers
FOR EACH ROW EXECUTE FUNCTION public.set_transfer_updated_at();

-- ============================================================
-- 3. NUMERACIÓN TRF-YYYY-#### (atómica por año)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.transfer_number_sequences (
    year         INTEGER PRIMARY KEY,
    last_number  INTEGER NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION public.generate_transfer_number()
RETURNS TEXT AS $$
DECLARE
    current_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE);
    next_number  INTEGER;
BEGIN
    INSERT INTO public.transfer_number_sequences (year, last_number)
    VALUES (current_year, 0)
    ON CONFLICT (year) DO NOTHING;

    UPDATE public.transfer_number_sequences
    SET last_number = last_number + 1
    WHERE year = current_year
    RETURNING last_number INTO next_number;

    RETURN 'TRF-' || current_year || '-' || LPAD(next_number::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.assign_transfer_number()
RETURNS trigger AS $$
BEGIN
    IF NEW.transfer_number IS NULL OR NEW.transfer_number = '' THEN
        NEW.transfer_number := public.generate_transfer_number();
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_transfers_number ON public.asset_transfers;
CREATE TRIGGER trg_transfers_number
BEFORE INSERT ON public.asset_transfers
FOR EACH ROW EXECUTE FUNCTION public.assign_transfer_number();

-- ============================================================
-- 4. APROBACIONES (workflow 1/2/3 según urgencia)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.asset_transfer_approvals (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_id     UUID NOT NULL REFERENCES public.asset_transfers(id) ON DELETE CASCADE,
    approver_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    approver_name   VARCHAR(100) NOT NULL,
    approval_role   approval_role NOT NULL DEFAULT 'SUPER_ADMIN',
    decision        approval_decision NOT NULL,
    comments        TEXT,
    decided_at      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT uq_transfer_approver UNIQUE (transfer_id, approver_id)
);

CREATE INDEX IF NOT EXISTS idx_transfer_approvals_transfer ON public.asset_transfer_approvals(transfer_id);
CREATE INDEX IF NOT EXISTS idx_transfer_approvals_approver ON public.asset_transfer_approvals(approver_id);

-- ============================================================
-- 5. EVENTOS / TIMELINE
-- ============================================================
CREATE TABLE IF NOT EXISTS public.asset_transfer_events (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transfer_id UUID NOT NULL REFERENCES public.asset_transfers(id) ON DELETE CASCADE,
    event_type  TEXT NOT NULL CHECK (event_type IN (
        'SOLICITADA', 'APROBADA', 'RECHAZADA', 'ESCALADA',
        'EN_TRANSITO', 'COMPLETADA', 'CANCELADA', 'COMENTARIO'
    )),
    user_id     UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    user_name   VARCHAR(100),
    comments    TEXT,
    metadata    JSONB,
    created_at  TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transfer_events_transfer ON public.asset_transfer_events(transfer_id);

-- ============================================================
-- 6. assets.is_transferable (gate de transferibilidad)
-- ============================================================
ALTER TABLE public.assets
ADD COLUMN IF NOT EXISTS is_transferable BOOLEAN NOT NULL DEFAULT true;

-- ============================================================
-- 7. AUDIT LOG: ampliar constraint con acciones TRANSFER_*
-- ============================================================
ALTER TABLE public.audit_log DROP CONSTRAINT IF EXISTS chk_audit_action;

ALTER TABLE public.audit_log ADD CONSTRAINT chk_audit_action CHECK (
    action IN (
        'CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT',
        'LOGIN_FAILED','EXPORT','PRINT','ASSIGN','APPROVE','REJECT','RESTORE',
        'TRANSFER_REQUESTED','TRANSFER_APPROVED','TRANSFER_REJECTED',
        'TRANSFER_EXECUTED','TRANSFER_COMPLETED','TRANSFER_CANCELLED'
    )
);

-- ============================================================
-- 8. STORAGE: bucket transfer-evidence
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('transfer-evidence', 'transfer-evidence', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Authenticated users can upload transfer evidence"
ON storage.objects
FOR INSERT
WITH CHECK (
    bucket_id = 'transfer-evidence'
    AND auth.uid() IS NOT NULL
);

CREATE POLICY "Authenticated users can view transfer evidence"
ON storage.objects
FOR SELECT
USING (
    bucket_id = 'transfer-evidence'
    AND auth.uid() IS NOT NULL
);

CREATE POLICY "Admins can delete transfer evidence"
ON storage.objects
FOR DELETE
USING (
    bucket_id = 'transfer-evidence'
    AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'admin'
    )
);

-- ============================================================
-- 9. RLS
-- ============================================================
ALTER TABLE public.asset_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_transfer_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_transfer_events ENABLE ROW LEVEL SECURITY;

-- asset_transfers: lectura autenticada, escritura técnico/admin
DROP POLICY IF EXISTS "transfers_select_auth" ON public.asset_transfers;
CREATE POLICY "transfers_select_auth"
ON public.asset_transfers FOR SELECT
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "transfers_insert_tech_admin" ON public.asset_transfers;
CREATE POLICY "transfers_insert_tech_admin"
ON public.asset_transfers FOR INSERT
WITH CHECK (public.is_technician_or_admin());

DROP POLICY IF EXISTS "transfers_update_tech_admin" ON public.asset_transfers;
CREATE POLICY "transfers_update_tech_admin"
ON public.asset_transfers FOR UPDATE
USING (public.is_technician_or_admin())
WITH CHECK (public.is_technician_or_admin());

DROP POLICY IF EXISTS "transfers_delete_admin" ON public.asset_transfers;
CREATE POLICY "transfers_delete_admin"
ON public.asset_transfers FOR DELETE
USING (public.is_admin());

-- aprobaciones: lectura autenticada, escritura solo admin
DROP POLICY IF EXISTS "transfer_approvals_select_auth" ON public.asset_transfer_approvals;
CREATE POLICY "transfer_approvals_select_auth"
ON public.asset_transfer_approvals FOR SELECT
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "transfer_approvals_insert_admin" ON public.asset_transfer_approvals;
CREATE POLICY "transfer_approvals_insert_admin"
ON public.asset_transfer_approvals FOR INSERT
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "transfer_approvals_delete_admin" ON public.asset_transfer_approvals;
CREATE POLICY "transfer_approvals_delete_admin"
ON public.asset_transfer_approvals FOR DELETE
USING (public.is_admin());

-- eventos: lectura autenticada, inserción autenticada
DROP POLICY IF EXISTS "transfer_events_select_auth" ON public.asset_transfer_events;
CREATE POLICY "transfer_events_select_auth"
ON public.asset_transfer_events FOR SELECT
USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "transfer_events_insert_auth" ON public.asset_transfer_events;
CREATE POLICY "transfer_events_insert_auth"
ON public.asset_transfer_events FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

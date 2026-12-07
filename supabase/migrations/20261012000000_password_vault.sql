-- Migration: Gestor de contraseñas (bóveda compartida, cifrado E2E, solo admins)
-- El servidor SOLO almacena blobs cifrados con AES-256-GCM del lado del cliente.
-- La DEK de la bóveda nunca viaja en claro: se guarda envuelta (AES-KW) por admin
-- en vault_key_envelopes, derivando la KEK con PBKDF2 de la master password.
-- Invitaciones: un admin desbloqueado envuelve la DEK con un código de un solo uso
-- que entrega fuera del sistema al nuevo admin (vault_invites).

CREATE TABLE IF NOT EXISTS password_vaults (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL DEFAULT 'General',
    description TEXT,
    rotation_required BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vault_key_envelopes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id UUID NOT NULL REFERENCES password_vaults(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    wrapped_dek TEXT NOT NULL,
    salt TEXT NOT NULL,
    iterations INTEGER NOT NULL DEFAULT 600000,
    algo TEXT NOT NULL DEFAULT 'PBKDF2-SHA256/AES-KW-256/AES-GCM-256',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (vault_id, user_id)
);

CREATE TABLE IF NOT EXISTS vault_invites (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id UUID NOT NULL REFERENCES password_vaults(id) ON DELETE CASCADE,
    invited_user_id UUID NOT NULL,
    wrapped_dek TEXT NOT NULL,
    salt TEXT NOT NULL,
    iterations INTEGER NOT NULL DEFAULT 600000,
    created_by UUID,
    expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '48 hours'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (vault_id, invited_user_id)
);

CREATE TABLE IF NOT EXISTS vault_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id UUID NOT NULL REFERENCES password_vaults(id) ON DELETE CASCADE,
    folder TEXT NOT NULL DEFAULT 'General',
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'login',
    url TEXT,
    username TEXT,
    username_enc TEXT,
    password_enc TEXT NOT NULL,
    notes_enc TEXT,
    totp_seed_enc TEXT,
    api_key_enc TEXT,
    tags TEXT[] NOT NULL DEFAULT '{}',
    favorite BOOLEAN NOT NULL DEFAULT FALSE,
    expires_at TIMESTAMPTZ,
    search_blind_index TEXT,
    created_by UUID,
    updated_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_vault_category CHECK (
        category IN ('login', 'api_key', 'servidor', 'wifi', 'nota', 'tarjeta', 'otro')
    )
);

CREATE TABLE IF NOT EXISTS vault_item_versions (
    id BIGSERIAL PRIMARY KEY,
    item_id UUID NOT NULL REFERENCES vault_items(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    password_enc TEXT NOT NULL,
    changed_by UUID,
    change_reason TEXT,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (item_id, version)
);

CREATE INDEX IF NOT EXISTS idx_vault_items_vault ON vault_items (vault_id);
CREATE INDEX IF NOT EXISTS idx_vault_items_folder ON vault_items (vault_id, folder);
CREATE INDEX IF NOT EXISTS idx_vault_items_search ON vault_items (search_blind_index);
CREATE INDEX IF NOT EXISTS idx_vault_items_expires ON vault_items (expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_vault_envelopes_user ON vault_key_envelopes (user_id);
CREATE INDEX IF NOT EXISTS idx_vault_invites_user ON vault_invites (invited_user_id);

-- RLS: acceso exclusivo para administradores (lectura y escritura).
-- Técnicos, usuarios y auditores NO tienen acceso a estas tablas.
ALTER TABLE password_vaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_key_envelopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_item_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS vault_admin_all ON password_vaults;
CREATE POLICY vault_admin_all ON password_vaults
    FOR ALL USING (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    );

DROP POLICY IF EXISTS vault_envelopes_admin_all ON vault_key_envelopes;
CREATE POLICY vault_envelopes_admin_all ON vault_key_envelopes
    FOR ALL USING (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    );

DROP POLICY IF EXISTS vault_invites_admin_all ON vault_invites;
CREATE POLICY vault_invites_admin_all ON vault_invites
    FOR ALL USING (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    );

DROP POLICY IF EXISTS vault_items_admin_all ON vault_items;
CREATE POLICY vault_items_admin_all ON vault_items
    FOR ALL USING (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    );

DROP POLICY IF EXISTS vault_versions_admin_all ON vault_item_versions;
CREATE POLICY vault_versions_admin_all ON vault_item_versions
    FOR ALL USING (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    ) WITH CHECK (
        EXISTS (SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
    );

-- Auditoría: permitir acciones REVEAL / COPY / SHARE para rastrear acceso a secretos.
-- (Los valores CREATE/UPDATE/DELETE/READ ya existen; solo se amplía el catálogo.)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_audit_action'
    ) THEN
        ALTER TABLE audit_log DROP CONSTRAINT chk_audit_action;
    END IF;
END $$;

ALTER TABLE audit_log ADD CONSTRAINT chk_audit_action CHECK (
    action IN ('CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT',
               'LOGIN_FAILED','EXPORT','PRINT','ASSIGN','APPROVE','REJECT','RESTORE',
               'TRANSFER_REQUESTED','TRANSFER_APPROVED','TRANSFER_REJECTED',
               'TRANSFER_EXECUTED','TRANSFER_COMPLETED','TRANSFER_CANCELLED',
               'REVEAL','COPY','SHARE')
);

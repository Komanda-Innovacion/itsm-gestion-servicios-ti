-- Migration: Sistema de Log de Auditoría Transversal
-- Crea tablas audit_log y audit_config con triggers de inmutabilidad

CREATE TABLE IF NOT EXISTS audit_log (
    id BIGSERIAL PRIMARY KEY,
    "timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    timezone TEXT NOT NULL DEFAULT 'America/Mexico_City',
    user_id INTEGER NOT NULL,
    username TEXT NOT NULL,
    user_role TEXT NOT NULL,
    user_ip TEXT,
    user_agent TEXT,
    session_id TEXT,
    action TEXT NOT NULL,
    module TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id BIGINT,
    entity_description TEXT,
    field_name TEXT,
    old_value TEXT,
    new_value TEXT,
    change_reason TEXT,
    severity TEXT NOT NULL DEFAULT 'INFO',
    is_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
    correlation_id TEXT,
    application_version TEXT,
    additional_data JSONB,
    CONSTRAINT chk_audit_action CHECK (
        action IN ('CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT',
                   'LOGIN_FAILED','EXPORT','PRINT','ASSIGN','APPROVE','REJECT','RESTORE')
    ),
    CONSTRAINT chk_audit_severity CHECK (
        severity IN ('INFO','LOW','MEDIUM','HIGH','CRITICAL')
    )
);

CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log ("timestamp");
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log (user_id, username);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_log (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_module ON audit_log (module);
CREATE INDEX IF NOT EXISTS idx_audit_severity ON audit_log (severity);
CREATE INDEX IF NOT EXISTS idx_audit_correlation ON audit_log (correlation_id);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log (action);

CREATE TABLE IF NOT EXISTS audit_config (
    id SERIAL PRIMARY KEY,
    retention_days INTEGER DEFAULT 365,
    is_immutable BOOLEAN DEFAULT TRUE,
    track_reads BOOLEAN DEFAULT FALSE,
    auto_export_enabled BOOLEAN DEFAULT FALSE,
    auto_export_period TEXT DEFAULT 'monthly',
    alert_email TEXT,
    enable_real_time BOOLEAN DEFAULT TRUE,
    sensitive_fields JSONB DEFAULT '["password","token","api_key","secret","private_key"]'::jsonb,
    slack_webhook_url TEXT,
    updated_at TIMESTAMPTZ(6),
    updated_by INTEGER
);

INSERT INTO audit_config (id, retention_days, is_immutable, track_reads)
VALUES (1, 365, TRUE, FALSE)
ON CONFLICT (id) DO NOTHING;

-- Función y trigger de inmutabilidad
CREATE OR REPLACE FUNCTION prevent_audit_mod()
RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_log es inmutable. Use el proceso de retención para purgar registros.';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_log_no_mod ON audit_log;
CREATE TRIGGER audit_log_no_mod
BEFORE UPDATE OR DELETE ON audit_log
FOR EACH ROW EXECUTE FUNCTION prevent_audit_mod();

-- Función para purgado según retención
CREATE OR REPLACE FUNCTION purge_old_audit_logs(retention_days INTEGER DEFAULT NULL)
RETURNS INTEGER AS $$
DECLARE
    days_to_keep INTEGER;
    deleted_count INTEGER;
BEGIN
    IF retention_days IS NULL THEN
        SELECT COALESCE(ac.retention_days, 365) INTO days_to_keep
        FROM audit_config ac WHERE ac.id = 1;
    ELSE
        days_to_keep := retention_days;
    END IF;

    -- Necesitamos deshabilitar el trigger temporalmente
    ALTER TABLE audit_log DISABLE TRIGGER audit_log_no_mod;

    DELETE FROM audit_log
    WHERE "timestamp" < (now() - INTERVAL '1 day' * days_to_keep);

    GET DIAGNOSTICS deleted_count = ROW_COUNT;

    ALTER TABLE audit_log ENABLE TRIGGER audit_log_no_mod;

    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS: solo admin/auditor pueden leer; inserciones siempre permitidas
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_log_select_admin ON audit_log;
CREATE POLICY audit_log_select_admin ON audit_log
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles up
            WHERE up.id = auth.uid()
              AND up.role IN ('admin', 'auditor')
        )
    );

DROP POLICY IF EXISTS audit_log_insert_all ON audit_log;
CREATE POLICY audit_log_insert_all ON audit_log
    FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS audit_config_admin ON audit_config;
CREATE POLICY audit_config_admin ON audit_config
    FOR ALL USING (
        EXISTS (
            SELECT 1 FROM profiles up
            WHERE up.id = auth.uid()
              AND up.role = 'admin'
        )
    );

-- Tabla de archivo para registros históricos (>365 días)
CREATE TABLE IF NOT EXISTS audit_log_archive (
    LIKE audit_log INCLUDING ALL
);

ALTER TABLE audit_log_archive ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS audit_log_archive_admin ON audit_log_archive;
CREATE POLICY audit_log_archive_admin ON audit_log_archive
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles up
            WHERE up.id = auth.uid()
              AND up.role IN ('admin', 'auditor')
        )
    );

-- Función para archivar y purgar registros antiguos
CREATE OR REPLACE FUNCTION archive_old_audit_logs()
RETURNS INTEGER AS $$
DECLARE
    days_to_keep INTEGER;
    archived_count INTEGER;
BEGIN
    SELECT COALESCE(ac.retention_days, 365) INTO days_to_keep
    FROM audit_config ac WHERE ac.id = 1;

    INSERT INTO audit_log_archive
    SELECT * FROM audit_log
    WHERE "timestamp" < (now() - INTERVAL '1 day' * days_to_keep);

    GET DIAGNOSTICS archived_count = ROW_COUNT;

    ALTER TABLE audit_log DISABLE TRIGGER audit_log_no_mod;
    DELETE FROM audit_log
    WHERE "timestamp" < (now() - INTERVAL '1 day' * days_to_keep);
    ALTER TABLE audit_log ENABLE TRIGGER audit_log_no_mod;

    RETURN archived_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

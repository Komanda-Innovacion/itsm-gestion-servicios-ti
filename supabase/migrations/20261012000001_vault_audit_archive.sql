-- Migration: alinear catálogo de acciones en audit_log_archive con audit_log
-- (incluye TRANSFER_*, REVEAL, COPY, SHARE para que el archivado no falle).

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'chk_audit_action'
          AND conrelid = 'audit_log_archive'::regclass
    ) THEN
        ALTER TABLE audit_log_archive DROP CONSTRAINT chk_audit_action;
    END IF;
END $$;

ALTER TABLE audit_log_archive ADD CONSTRAINT chk_audit_action CHECK (
    action IN ('CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT',
               'LOGIN_FAILED','EXPORT','PRINT','ASSIGN','APPROVE','REJECT','RESTORE',
               'TRANSFER_REQUESTED','TRANSFER_APPROVED','TRANSFER_REJECTED',
               'TRANSFER_EXECUTED','TRANSFER_COMPLETED','TRANSFER_CANCELLED',
               'REVEAL','COPY','SHARE')
);

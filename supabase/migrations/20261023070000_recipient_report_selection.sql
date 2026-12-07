-- Selección de reportes por destinatario adicional (semanal y/o mensual).
-- Los destinatarios existentes quedan con ambos (comportamiento actual, sin sorpresas).
-- Los administradores NO usan estas columnas: reciben ambos automáticamente.

ALTER TABLE weekly_summary_recipients
  ADD COLUMN IF NOT EXISTS receives_weekly BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE weekly_summary_recipients
  ADD COLUMN IF NOT EXISTS receives_monthly BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN weekly_summary_recipients.receives_weekly IS 'Recibe el resumen semanal (requiere activo=true)';
COMMENT ON COLUMN weekly_summary_recipients.receives_monthly IS 'Recibe el reporte mensual (requiere activo=true)';

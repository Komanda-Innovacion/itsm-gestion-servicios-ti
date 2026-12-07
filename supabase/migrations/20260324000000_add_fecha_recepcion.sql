-- Agregar campo fecha_recepcion a factura_entregas
ALTER TABLE factura_entregas ADD COLUMN IF NOT EXISTS fecha_recepcion TIMESTAMPTZ;

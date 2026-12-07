-- Actualizar tickets existentes con estado 'sin_asignar' a 'nuevo'
UPDATE tickets SET status = 'nuevo' WHERE status = 'sin_asignar';

-- Cambiar el valor por defecto del enum a 'nuevo'
ALTER TABLE tickets ALTER COLUMN status SET DEFAULT 'nuevo'::ticket_status;
-- Set default status for new tickets to 'sin_asignar'
ALTER TABLE tickets ALTER COLUMN status SET DEFAULT 'sin_asignar'::ticket_status;
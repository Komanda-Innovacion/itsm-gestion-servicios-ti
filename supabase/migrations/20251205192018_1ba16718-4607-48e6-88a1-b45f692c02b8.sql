-- Actualizar closed_at para los tickets cerrados que no tienen fecha de cierre
UPDATE tickets 
SET closed_at = updated_at 
WHERE status = 'cerrado' AND closed_at IS NULL;
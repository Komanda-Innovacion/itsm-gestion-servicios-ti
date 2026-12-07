-- Add 'sin_asignar' to ticket_status enum
ALTER TYPE ticket_status ADD VALUE IF NOT EXISTS 'sin_asignar' BEFORE 'nuevo';
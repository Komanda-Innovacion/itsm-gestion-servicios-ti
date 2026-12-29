-- ============================================================================
-- LABORATORIO P0.2 — Columnas de correo preexistentes en producción.
--
-- Pieza de laboratorio (no migración del proyecto): en la base real,
-- tickets.sender_email/sender_name/channel existían del esquema original del
-- helpdesk (la migración 20261022000001 del portal las asume; las de diciembre
-- 20261209153052 y 20261222000000 las RESTAURAN con ADD COLUMN IF NOT EXISTS
-- tras una restauración que las perdió). El repo no contiene la migración
-- original, así que el laboratorio las define aquí; la cadena real posterior
-- es idempotente respecto a ellas.
-- ============================================================================

ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS sender_email text;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS sender_name text;
ALTER TABLE public.tickets ADD COLUMN IF NOT EXISTS channel text DEFAULT 'manual';

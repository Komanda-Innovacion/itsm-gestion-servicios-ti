-- 1. Add asset_id column to tickets table
ALTER TABLE tickets 
ADD COLUMN asset_id uuid REFERENCES assets(id) ON DELETE SET NULL;

-- 2. Add requires_asset column to ticket_categories
ALTER TABLE ticket_categories
ADD COLUMN requires_asset boolean DEFAULT true;

-- Update categories that don't require asset
UPDATE ticket_categories 
SET requires_asset = false 
WHERE name IN ('Alta de usuario', 'Baja De Usuario', 'Consulta', 'Consumibles', 'Reportes');

-- 3. Add has_global_asset_access column to helpdesk_clients
ALTER TABLE helpdesk_clients
ADD COLUMN has_global_asset_access boolean DEFAULT false;

-- Mark special clients with global access
UPDATE helpdesk_clients 
SET has_global_asset_access = true 
WHERE email IN ('tecnico.norte@ejemplo.com', 'tecnico.sur@ejemplo.com');

-- Create index for better performance on asset_id lookups
CREATE INDEX idx_tickets_asset_id ON tickets(asset_id) WHERE asset_id IS NOT NULL;
-- Marcar cliente acceso.global@ejemplo.com como acceso global a equipos
UPDATE helpdesk_clients 
SET has_global_asset_access = true 
WHERE email = 'acceso.global@ejemplo.com';
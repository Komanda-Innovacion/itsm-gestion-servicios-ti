-- Marcar cliente towerpizza.ia@gmail.com como acceso global a equipos
UPDATE helpdesk_clients 
SET has_global_asset_access = true 
WHERE email = 'towerpizza.ia@gmail.com';
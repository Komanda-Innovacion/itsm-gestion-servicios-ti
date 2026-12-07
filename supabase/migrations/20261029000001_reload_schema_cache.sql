-- Recarga de caché de esquema en PostgREST (tras crear funciones RPC nuevas)
NOTIFY pgrst, 'reload schema';

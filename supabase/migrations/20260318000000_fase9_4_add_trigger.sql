-- Trigger para enviar email automáticamente al crear factura
-- Usa Supabase Database Webhooks para llamar a la Edge Function

-- Crear función trigger
CREATE OR REPLACE FUNCTION notify_factura_created()
RETURNS TRIGGER AS $$
BEGIN
  -- Disparar evento para webhook
  PERFORM pg_notify(
    'factura_created',
    json_build_object(
      'facturaId', NEW.id,
      'action', TG_OP
    )::text
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Crear trigger
DROP TRIGGER IF EXISTS trigger_factura_created ON facturas;
CREATE TRIGGER trigger_factura_created
  AFTER INSERT ON facturas
  FOR EACH ROW
  EXECUTE FUNCTION notify_factura_created();

-- Nota: Configurar Database Webhook en Supabase Dashboard:
-- 1. Ir a Database > Webhooks
-- 2. Crear nuevo webhook:
--    - Name: send-factura-notification
--    - Table: facturas
--    - Events: Insert
--    - URL: https://[project-ref].supabase.co/functions/v1/send-factura-notification
--    - Headers: Authorization: Bearer [ANON_KEY]

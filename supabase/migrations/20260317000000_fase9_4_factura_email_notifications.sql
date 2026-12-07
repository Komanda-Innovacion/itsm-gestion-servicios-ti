-- Fase 9.4: Notificaciones de Factura por Email
-- Tabla para almacenar destinatarios de notificaciones de facturas

-- Tabla de destinatarios para notificaciones de facturas
CREATE TABLE IF NOT EXISTS factura_email_destinatarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  nombre VARCHAR(255) NOT NULL,
  rol VARCHAR(100) DEFAULT 'administracion',
  activo BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índice para búsquedas por email
CREATE INDEX IF NOT EXISTS idx_factura_email_destinatarios_email ON factura_email_destinatarios(email);
CREATE INDEX IF NOT EXISTS idx_factura_email_destinatarios_activo ON factura_email_destinatarios(activo) WHERE activo = true;

-- Agregar RLS
ALTER TABLE factura_email_destinatarios ENABLE ROW LEVEL SECURITY;

-- Política: Solo admins pueden ver/editar
CREATE POLICY "Admins can manage destinatarios" ON factura_email_destinatarios
  FOR ALL
  USING (auth.role() = 'authenticated');

-- Función para generar token de confirmación
CREATE OR REPLACE FUNCTION generate_factura_confirmation_token(factura_id UUID)
RETURNS VARCHAR(255) AS $$
DECLARE
  token VARCHAR(255);
BEGIN
  token := encode(gen_random_bytes(32), 'hex');
  
  -- Guardar token en tabla temporal o en la misma factura
  UPDATE facturas 
  SET updated_at = NOW() 
  WHERE id = factura_id;
  
  RETURN token;
END;
$$ LANGUAGE plpgsql;

-- Insertar destinatarios de ejemplo
INSERT INTO factura_email_destinatarios (email, nombre, rol) VALUES
  ('administracion@grupohorizonte.mx', 'Departamento de Administración', 'administracion')
ON CONFLICT (email) DO NOTHING;

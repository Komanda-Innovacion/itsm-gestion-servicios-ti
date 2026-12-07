-- Fase 7: Sistema de Control de Facturas
-- Migración para crear tablas de control de flujo de facturas

-- 1. Tabla de estados de factura
CREATE TABLE IF NOT EXISTS factura_estados (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre VARCHAR(50) UNIQUE NOT NULL,
    descripcion TEXT,
    es_inicial BOOLEAN DEFAULT FALSE,
    es_final BOOLEAN DEFAULT FALSE,
    orden INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Tabla principal de facturas
CREATE TABLE IF NOT EXISTS facturas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    folio VARCHAR(20) UNIQUE NOT NULL,
    purchase_id UUID REFERENCES purchases(id) ON DELETE SET NULL,
    proveedor VARCHAR(255) NOT NULL,
    numero_factura VARCHAR(50) NOT NULL,
    fecha_factura DATE NOT NULL,
    tipo_compra VARCHAR(50) NOT NULL,
    monto DECIMAL(12,2) NOT NULL,
    archivo_pdf TEXT,
    archivo_xml TEXT,
    estado_actual_id UUID REFERENCES factura_estados(id),
    usuario_registro_id UUID REFERENCES auth.users(id),
    usuario_valida_id UUID REFERENCES auth.users(id),
    fecha_validacion TIMESTAMPTZ,
    fecha_registro TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabla de historial de cambios
CREATE TABLE IF NOT EXISTS factura_historial (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    factura_id UUID REFERENCES facturas(id) ON DELETE CASCADE,
    estado_anterior_id UUID REFERENCES factura_estados(id),
    estado_nuevo_id UUID REFERENCES factura_estados(id),
    usuario_id UUID REFERENCES auth.users(id),
    accion VARCHAR(100) NOT NULL,
    comentario TEXT,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Tabla de entregas
CREATE TABLE IF NOT EXISTS factura_entregas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    factura_id UUID REFERENCES facturas(id) ON DELETE CASCADE UNIQUE,
    usuario_entrega_id UUID REFERENCES auth.users(id),
    usuario_recibe_id UUID REFERENCES auth.users(id),
    fecha_entrega TIMESTAMPTZ DEFAULT NOW(),
    tipo_entrega VARCHAR(20) NOT NULL,
    observaciones TEXT
);

-- 5. Insertar estados iniciales
INSERT INTO factura_estados (nombre, descripcion, es_inicial, es_final, orden) VALUES
    ('registrada_ti', 'Factura registrada por área de TI', TRUE, FALSE, 1),
    ('validada', 'Factura validada por área de TI', FALSE, FALSE, 2),
    ('pendiente_entrega', 'Pendiente de entrega a Administración', FALSE, FALSE, 3),
    ('entregada', 'Entregada a Administración', FALSE, FALSE, 4),
    ('confirmada', 'Confirmada recepción por Administración', FALSE, TRUE, 5)
ON CONFLICT (nombre) DO NOTHING;

-- 6. Índices para rendimiento
CREATE INDEX IF NOT EXISTS idx_facturas_estado ON facturas(estado_actual_id);
CREATE INDEX IF NOT EXISTS idx_facturas_folio ON facturas(folio);
CREATE INDEX IF NOT EXISTS idx_facturas_fecha ON facturas(fecha_factura);
CREATE INDEX IF NOT EXISTS idx_facturas_purchase ON facturas(purchase_id);
CREATE INDEX IF NOT EXISTS idx_historial_factura ON factura_historial(factura_id, timestamp DESC);

-- 7. Habilitar RLS
ALTER TABLE factura_estados ENABLE ROW LEVEL SECURITY;
ALTER TABLE facturas ENABLE ROW LEVEL SECURITY;
ALTER TABLE factura_historial ENABLE ROW LEVEL SECURITY;
ALTER TABLE factura_entregas ENABLE ROW LEVEL SECURITY;

-- 8. Políticas RLS
-- factura_estados: readable by all authenticated users
CREATE POLICY "factura_estados_select" ON factura_estados
    FOR SELECT TO authenticated USING (true);

-- facturas: readable by all, writable by authenticated
CREATE POLICY "facturas_select" ON facturas
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "facturas_insert" ON facturas
    FOR INSERT TO authenticated WITH CHECK (auth.uid() = usuario_registro_id OR auth.role() = 'authenticated');

CREATE POLICY "facturas_update" ON facturas
    FOR UPDATE TO authenticated USING (true);

-- factura_historial: readable by all
CREATE POLICY "factura_historial_select" ON factura_historial
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "factura_historial_insert" ON factura_historial
    FOR INSERT TO authenticated WITH CHECK (true);

-- factura_entregas: readable by all
CREATE POLICY "factura_entregas_select" ON factura_entregas
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "factura_entregas_insert" ON factura_entregas
    FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "factura_entregas_update" ON factura_entregas
    FOR UPDATE TO authenticated USING (true);

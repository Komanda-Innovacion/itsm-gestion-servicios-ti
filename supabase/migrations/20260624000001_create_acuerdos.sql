-- Acuerdos y Seguimiento - Esquema completo

-- Secuencia para IDs autoincrementales tipo AC-YYYY-NNNNN
CREATE SEQUENCE IF NOT EXISTS acuerdo_folio_seq START 1;

-- Tabla principal de acuerdos
CREATE TABLE IF NOT EXISTS acuerdos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folio TEXT NOT NULL UNIQUE,
  titulo TEXT NOT NULL,
  descripcion TEXT,
  responsable_principal UUID REFERENCES profiles(id),
  area TEXT,
  prioridad TEXT NOT NULL DEFAULT 'media' CHECK (prioridad IN ('baja', 'media', 'alta', 'critica')),
  origen TEXT NOT NULL CHECK (origen IN ('minuta', 'proyecto', 'direccion', 'proveedor', 'help_desk', 'compra', 'otro')),
  origen_id UUID, -- ID de la entidad origen (minuta, ticket, etc.)
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_proceso', 'en_espera', 'completado', 'cancelado', 'vencido')),
  porcentaje_avance INTEGER DEFAULT 0 CHECK (porcentaje_avance >= 0 AND porcentaje_avance <= 100),
  fecha_creacion TIMESTAMPTZ DEFAULT now(),
  fecha_compromiso TIMESTAMPTZ,
  fecha_completado TIMESTAMPTZ,
  observaciones TEXT,
  proyecto TEXT,
  unidad_negocio_id UUID REFERENCES business_units(id),
  created_by UUID REFERENCES profiles(id) NOT NULL,
  updated_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_acuerdos_estado ON acuerdos(estado);
CREATE INDEX IF NOT EXISTS idx_acuerdos_responsable ON acuerdos(responsable_principal);
CREATE INDEX IF NOT EXISTS idx_acuerdos_fecha_compromiso ON acuerdos(fecha_compromiso);
CREATE INDEX IF NOT EXISTS idx_acuerdos_origen ON acuerdos(origen);
CREATE INDEX IF NOT EXISTS idx_acuerdos_area ON acuerdos(area);
CREATE INDEX IF NOT EXISTS idx_acuerdos_folio ON acuerdos(folio);

-- Participantes del acuerdo
CREATE TABLE IF NOT EXISTS acuerdo_participantes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acuerdo_id UUID REFERENCES acuerdos(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id) NOT NULL,
  rol TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(acuerdo_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_acuerdo_participantes_acuerdo ON acuerdo_participantes(acuerdo_id);
CREATE INDEX IF NOT EXISTS idx_acuerdo_participantes_user ON acuerdo_participantes(user_id);

-- Comentarios del acuerdo
CREATE TABLE IF NOT EXISTS acuerdo_comentarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acuerdo_id UUID REFERENCES acuerdos(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id) NOT NULL,
  comentario TEXT NOT NULL,
  tipo TEXT NOT NULL DEFAULT 'seguimiento' CHECK (tipo IN ('seguimiento', 'observacion', 'bloqueo', 'avance')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_acuerdo_comentarios_acuerdo ON acuerdo_comentarios(acuerdo_id);

-- Adjuntos del acuerdo
CREATE TABLE IF NOT EXISTS acuerdo_adjuntos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acuerdo_id UUID REFERENCES acuerdos(id) ON DELETE CASCADE NOT NULL,
  nombre_archivo TEXT NOT NULL,
  tipo_archivo TEXT NOT NULL,
  tamano_bytes BIGINT,
  url TEXT NOT NULL,
  user_id UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_acuerdo_adjuntos_acuerdo ON acuerdo_adjuntos(acuerdo_id);

-- Historial / Timeline del acuerdo
CREATE TABLE IF NOT EXISTS acuerdo_historial (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acuerdo_id UUID REFERENCES acuerdos(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id),
  accion TEXT NOT NULL,
  descripcion TEXT,
  valor_anterior TEXT,
  valor_nuevo TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_acuerdo_historial_acuerdo ON acuerdo_historial(acuerdo_id);
CREATE INDEX IF NOT EXISTS idx_acuerdo_historial_fecha ON acuerdo_historial(created_at);

-- Relaciones con otros módulos
CREATE TABLE IF NOT EXISTS acuerdo_relaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acuerdo_id UUID REFERENCES acuerdos(id) ON DELETE CASCADE NOT NULL,
  entidad_tipo TEXT NOT NULL CHECK (entidad_tipo IN ('minuta', 'ticket', 'compra', 'mantenimiento', 'proyecto', 'proveedor')),
  entidad_id UUID NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(acuerdo_id, entidad_tipo, entidad_id)
);

CREATE INDEX IF NOT EXISTS idx_acuerdo_relaciones_acuerdo ON acuerdo_relaciones(acuerdo_id);
CREATE INDEX IF NOT EXISTS idx_acuerdo_relaciones_entidad ON acuerdo_relaciones(entidad_tipo, entidad_id);

-- Notificaciones programadas
CREATE TABLE IF NOT EXISTS acuerdo_notificaciones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acuerdo_id UUID REFERENCES acuerdos(id) ON DELETE CASCADE NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('proximo_vencer_7d', 'proximo_vencer_3d', 'proximo_vencer_1d', 'vencimiento', 'vencido', 'cambio_estado', 'asignacion')),
  user_id UUID REFERENCES profiles(id),
  enviado BOOLEAN DEFAULT false,
  fecha_envio TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_acuerdo_notificaciones_acuerdo ON acuerdo_notificaciones(acuerdo_id);

-- Función para generar folio automático AC-YYYY-NNNNN
CREATE OR REPLACE FUNCTION generar_folio_acuerdo()
RETURNS TEXT AS $$
DECLARE
  anio TEXT;
  numero INTEGER;
  folio TEXT;
BEGIN
  anio := EXTRACT(YEAR FROM now())::TEXT;
  numero := nextval('acuerdo_folio_seq');
  folio := 'AC-' || anio || '-' || LPAD(numero::TEXT, 5, '0');
  RETURN folio;
END;
$$ LANGUAGE plpgsql;

-- Trigger para auto-generar folio
CREATE OR REPLACE FUNCTION trg_set_folio_acuerdo()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.folio IS NULL THEN
    NEW.folio := generar_folio_acuerdo();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_acuerdo_folio ON acuerdos;
CREATE TRIGGER trg_acuerdo_folio
  BEFORE INSERT ON acuerdos
  FOR EACH ROW
  EXECUTE FUNCTION trg_set_folio_acuerdo();

-- Trigger para historial de cambios
CREATE OR REPLACE FUNCTION trg_acuerdo_historial()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_nuevo)
    VALUES (NEW.id, NEW.created_by, 'creado', 'Acuerdo creado', NEW.estado);
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.estado IS DISTINCT FROM NEW.estado THEN
      INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_anterior, valor_nuevo)
      VALUES (NEW.id, NEW.updated_by, 'cambio_estado', 'Cambio de estado', OLD.estado, NEW.estado);
    END IF;
    IF OLD.responsable_principal IS DISTINCT FROM NEW.responsable_principal THEN
      INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_anterior, valor_nuevo)
      VALUES (NEW.id, NEW.updated_by, 'cambio_responsable', 'Cambio de responsable', OLD.responsable_principal::TEXT, NEW.responsable_principal::TEXT);
    END IF;
    IF OLD.porcentaje_avance IS DISTINCT FROM NEW.porcentaje_avance THEN
      INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_anterior, valor_nuevo)
      VALUES (NEW.id, NEW.updated_by, 'actualizacion_avance', 'Actualización de avance', OLD.porcentaje_avance::TEXT, NEW.porcentaje_avance::TEXT);
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_acuerdo_historial_trigger ON acuerdos;
CREATE TRIGGER trg_acuerdo_historial_trigger
  AFTER INSERT OR UPDATE ON acuerdos
  FOR EACH ROW
  EXECUTE FUNCTION trg_acuerdo_historial();

-- Trigger para auto-marcar como vencido
CREATE OR REPLACE FUNCTION trg_marcar_vencidos()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.fecha_compromiso < now() AND NEW.estado NOT IN ('completado', 'cancelado', 'vencido') THEN
    NEW.estado := 'vencido';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_acuerdo_vencimiento ON acuerdos;
CREATE TRIGGER trg_acuerdo_vencimiento
  BEFORE INSERT OR UPDATE ON acuerdos
  FOR EACH ROW
  EXECUTE FUNCTION trg_marcar_vencidos();

-- RLS
ALTER TABLE acuerdos ENABLE ROW LEVEL SECURITY;
ALTER TABLE acuerdo_participantes ENABLE ROW LEVEL SECURITY;
ALTER TABLE acuerdo_comentarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE acuerdo_adjuntos ENABLE ROW LEVEL SECURITY;
ALTER TABLE acuerdo_historial ENABLE ROW LEVEL SECURITY;
ALTER TABLE acuerdo_relaciones ENABLE ROW LEVEL SECURITY;
ALTER TABLE acuerdo_notificaciones ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Todos pueden ver acuerdos" ON acuerdos FOR SELECT USING (true);
CREATE POLICY "Admin y supervisor crean acuerdos" ON acuerdos FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
);
CREATE POLICY "Admin y supervisor editan acuerdos" ON acuerdos FOR UPDATE USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
);
CREATE POLICY "Admin elimina acuerdos" ON acuerdos FOR DELETE USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin')
);

-- Policies for related tables (mirror acuerdos)
CREATE POLICY "Todos ven participantes" ON acuerdo_participantes FOR SELECT USING (true);
CREATE POLICY "Admin/tecnico gestionan participantes" ON acuerdo_participantes FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
);

CREATE POLICY "Todos ven comentarios" ON acuerdo_comentarios FOR SELECT USING (true);
CREATE POLICY "Admin/tecnico crean comentarios" ON acuerdo_comentarios FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
);

CREATE POLICY "Todos ven adjuntos" ON acuerdo_adjuntos FOR SELECT USING (true);
CREATE POLICY "Admin/tecnico gestionan adjuntos" ON acuerdo_adjuntos FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
);

CREATE POLICY "Todos ven historial" ON acuerdo_historial FOR SELECT USING (true);
CREATE POLICY "Admin/tecnico ven notificaciones" ON acuerdo_notificaciones FOR SELECT USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
);

-- Create enum for maintenance status
CREATE TYPE maintenance_status AS ENUM ('pendiente', 'en_progreso', 'completado', 'cancelado');

-- Create enum for checklist item status
CREATE TYPE checklist_item_status AS ENUM ('completado', 'no_aplica', 'pendiente', 'con_observaciones');

-- Create maintenance_checklists table (templates)
CREATE TABLE public.maintenance_checklists (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    equipment_type_id UUID REFERENCES public.equipment_types(id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create maintenance_checklist_items table
CREATE TABLE public.maintenance_checklist_items (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    checklist_id UUID NOT NULL REFERENCES public.maintenance_checklists(id) ON DELETE CASCADE,
    category VARCHAR(100) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    is_required BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create maintenance_schedules table
CREATE TABLE public.maintenance_schedules (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    checklist_id UUID NOT NULL REFERENCES public.maintenance_checklists(id) ON DELETE RESTRICT,
    business_unit_id UUID NOT NULL REFERENCES public.business_units(id) ON DELETE RESTRICT,
    scheduled_date DATE NOT NULL,
    assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    status maintenance_status NOT NULL DEFAULT 'pendiente',
    notes TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create maintenance_records table (completed maintenance history)
CREATE TABLE public.maintenance_records (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    schedule_id UUID REFERENCES public.maintenance_schedules(id) ON DELETE SET NULL,
    asset_id UUID REFERENCES public.assets(id) ON DELETE SET NULL,
    checklist_id UUID NOT NULL REFERENCES public.maintenance_checklists(id) ON DELETE RESTRICT,
    business_unit_id UUID NOT NULL REFERENCES public.business_units(id) ON DELETE RESTRICT,
    performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    performed_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    duration_minutes INTEGER,
    general_notes TEXT,
    photos JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create maintenance_record_items table (detail of each checklist item)
CREATE TABLE public.maintenance_record_items (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    record_id UUID NOT NULL REFERENCES public.maintenance_records(id) ON DELETE CASCADE,
    checklist_item_id UUID NOT NULL REFERENCES public.maintenance_checklist_items(id) ON DELETE RESTRICT,
    status checklist_item_status NOT NULL DEFAULT 'pendiente',
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.maintenance_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_record_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies for maintenance_checklists
CREATE POLICY "Authenticated users can view checklists"
    ON public.maintenance_checklists FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage checklists"
    ON public.maintenance_checklists FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

-- RLS Policies for maintenance_checklist_items
CREATE POLICY "Authenticated users can view checklist items"
    ON public.maintenance_checklist_items FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage checklist items"
    ON public.maintenance_checklist_items FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

-- RLS Policies for maintenance_schedules
CREATE POLICY "Authenticated users can view schedules"
    ON public.maintenance_schedules FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage schedules"
    ON public.maintenance_schedules FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

-- RLS Policies for maintenance_records
CREATE POLICY "Authenticated users can view records"
    ON public.maintenance_records FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can insert records"
    ON public.maintenance_records FOR INSERT
    WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage records"
    ON public.maintenance_records FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

-- RLS Policies for maintenance_record_items
CREATE POLICY "Authenticated users can view record items"
    ON public.maintenance_record_items FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can insert record items"
    ON public.maintenance_record_items FOR INSERT
    WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage record items"
    ON public.maintenance_record_items FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

-- Create indexes for better performance
CREATE INDEX idx_checklist_items_checklist ON public.maintenance_checklist_items(checklist_id);
CREATE INDEX idx_schedules_business_unit ON public.maintenance_schedules(business_unit_id);
CREATE INDEX idx_schedules_status ON public.maintenance_schedules(status);
CREATE INDEX idx_schedules_date ON public.maintenance_schedules(scheduled_date);
CREATE INDEX idx_records_schedule ON public.maintenance_records(schedule_id);
CREATE INDEX idx_records_business_unit ON public.maintenance_records(business_unit_id);
CREATE INDEX idx_records_performed_date ON public.maintenance_records(performed_date);
CREATE INDEX idx_record_items_record ON public.maintenance_record_items(record_id);

-- Create triggers for updated_at
CREATE TRIGGER update_maintenance_checklists_updated_at
    BEFORE UPDATE ON public.maintenance_checklists
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_maintenance_schedules_updated_at
    BEFORE UPDATE ON public.maintenance_schedules
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default checklist based on the provided PDF
INSERT INTO public.maintenance_checklists (name, description, is_active)
VALUES ('Checklist de Mantenimiento Preventivo Semestral', 'Checklist estándar para mantenimiento preventivo de equipos de cómputo basado en las mejores prácticas.', true);

-- Insert checklist items
WITH checklist AS (SELECT id FROM public.maintenance_checklists WHERE name = 'Checklist de Mantenimiento Preventivo Semestral' LIMIT 1)
INSERT INTO public.maintenance_checklist_items (checklist_id, category, title, description, position, is_required)
SELECT checklist.id, category, title, description, position, is_required
FROM checklist, (VALUES
    -- Limpieza Física
    ('Limpieza Física', 'Limpieza de CPU', 'Realizar limpieza interna y externa del gabinete/CPU', 1, true),
    ('Limpieza Física', 'Limpieza de Monitor', 'Limpiar pantalla y carcasa del monitor', 2, true),
    ('Limpieza Física', 'Limpieza de Teclado', 'Limpiar teclas y superficie del teclado', 3, true),
    ('Limpieza Física', 'Limpieza de Mouse', 'Limpiar mouse y sensor óptico', 4, true),
    ('Limpieza Física', 'Limpieza de Área de Trabajo', 'Verificar limpieza del área de trabajo', 5, false),
    
    -- Limpieza Lógica
    ('Limpieza Lógica', 'Limpieza de Archivos Temporales', 'Eliminar archivos temporales del sistema', 6, true),
    ('Limpieza Lógica', 'Limpieza de Papelera', 'Vaciar papelera de reciclaje', 7, true),
    ('Limpieza Lógica', 'Desfragmentación de Disco', 'Ejecutar desfragmentación de disco (si aplica)', 8, false),
    ('Limpieza Lógica', 'Verificación de Espacio en Disco', 'Verificar espacio disponible en disco', 9, true),
    ('Limpieza Lógica', 'Limpieza de Programas Innecesarios', 'Desinstalar programas no autorizados o innecesarios', 10, true),
    
    -- Redes
    ('Redes', 'Verificación de Conectividad', 'Verificar conexión a la red local', 11, true),
    ('Redes', 'Verificación de Internet', 'Verificar acceso a Internet', 12, true),
    ('Redes', 'Verificación de Cable de Red', 'Revisar estado del cable de red', 13, false),
    ('Redes', 'Prueba de Velocidad', 'Realizar prueba de velocidad de conexión', 14, false),
    
    -- Antivirus
    ('Antivirus', 'Verificación de Antivirus Activo', 'Verificar que el antivirus esté activo y funcionando', 15, true),
    ('Antivirus', 'Actualización de Definiciones', 'Verificar/actualizar definiciones de virus', 16, true),
    ('Antivirus', 'Escaneo Completo', 'Ejecutar escaneo completo del sistema', 17, true),
    ('Antivirus', 'Revisión de Amenazas', 'Revisar y eliminar amenazas encontradas', 18, true),
    
    -- Usuarios
    ('Usuarios', 'Verificación de Usuario', 'Verificar que el usuario tenga acceso correcto', 19, true),
    ('Usuarios', 'Verificación de Permisos', 'Revisar permisos del usuario', 20, false),
    ('Usuarios', 'Cambio de Contraseña', 'Verificar política de cambio de contraseña', 21, false),
    
    -- Impresoras
    ('Impresoras', 'Verificación de Impresora', 'Verificar funcionamiento de impresora asignada', 22, false),
    ('Impresoras', 'Prueba de Impresión', 'Realizar prueba de impresión', 23, false),
    ('Impresoras', 'Verificación de Tóner/Tinta', 'Verificar niveles de tóner o tinta', 24, false),
    
    -- Telefonía
    ('Telefonía', 'Verificación de Teléfono', 'Verificar funcionamiento del teléfono', 25, false),
    ('Telefonía', 'Prueba de Llamada', 'Realizar prueba de llamada', 26, false),
    
    -- Cableado
    ('Cableado', 'Revisión de Cables', 'Revisar estado general del cableado', 27, false),
    ('Cableado', 'Organización de Cables', 'Organizar y ordenar cables', 28, false),
    ('Cableado', 'Verificación de Conexiones', 'Verificar que las conexiones estén firmes', 29, false)
) AS items(category, title, description, position, is_required);
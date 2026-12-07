-- Reporte Diario de Actividades
-- Permite a administradores y técnicos registrar un reporte de actividades por día,
-- con checklist opcional (basado en plantillas configurables) y fotos de evidencia.

-- Estado del reporte
CREATE TYPE public.activity_report_status AS ENUM ('borrador', 'enviado');

-- Plantillas de checklist configuradas por el admin en Configuración
CREATE TABLE IF NOT EXISTS public.activity_report_templates (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ítems de las plantillas
CREATE TABLE IF NOT EXISTS public.activity_report_template_items (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    template_id UUID NOT NULL REFERENCES public.activity_report_templates(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Reportes diarios: máximo uno por usuario y fecha
CREATE TABLE IF NOT EXISTS public.daily_activity_reports (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    report_date DATE NOT NULL,
    status public.activity_report_status NOT NULL DEFAULT 'borrador',
    summary TEXT,
    template_id UUID REFERENCES public.activity_report_templates(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, report_date)
);

-- Respuestas del checklist: snapshot del título al momento del reporte
CREATE TABLE IF NOT EXISTS public.daily_activity_report_items (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    report_id UUID NOT NULL REFERENCES public.daily_activity_reports(id) ON DELETE CASCADE,
    template_item_id UUID REFERENCES public.activity_report_template_items(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    completed BOOLEAN NOT NULL DEFAULT false,
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Fotos de evidencia
CREATE TABLE IF NOT EXISTS public.daily_activity_report_photos (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    report_id UUID NOT NULL REFERENCES public.daily_activity_reports(id) ON DELETE CASCADE,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Bucket público para fotos de reportes
INSERT INTO storage.buckets (id, name, public)
VALUES ('activity-report-photos', 'activity-report-photos', true)
ON CONFLICT (id) DO NOTHING;

-- RLS
ALTER TABLE public.activity_report_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_report_template_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_activity_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_activity_report_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_activity_report_photos ENABLE ROW LEVEL SECURITY;

-- Plantillas: lectura para autenticados, gestión solo admin
CREATE POLICY "Authenticated users can view activity templates"
    ON public.activity_report_templates FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage activity templates"
    ON public.activity_report_templates FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view activity template items"
    ON public.activity_report_template_items FOR SELECT
    USING (auth.uid() IS NOT NULL);

CREATE POLICY "Admins can manage activity template items"
    ON public.activity_report_template_items FOR ALL
    USING (is_admin())
    WITH CHECK (is_admin());

-- Reportes: solo el dueño (o admin) ve/edita; cualquier autenticado crea el suyo
CREATE POLICY "Owner or admin can view reports"
    ON public.daily_activity_reports FOR SELECT
    USING (auth.uid() = user_id OR is_admin());

CREATE POLICY "Users can create own reports"
    ON public.daily_activity_reports FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owner or admin can update reports"
    ON public.daily_activity_reports FOR UPDATE
    USING (auth.uid() = user_id OR is_admin())
    WITH CHECK (auth.uid() = user_id OR is_admin());

CREATE POLICY "Owner or admin can delete reports"
    ON public.daily_activity_reports FOR DELETE
    USING (auth.uid() = user_id OR is_admin());

-- Ítems y fotos vía el reporte padre
CREATE POLICY "View report items"
    ON public.daily_activity_report_items FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.daily_activity_reports r
        WHERE r.id = report_id AND (r.user_id = auth.uid() OR is_admin())
    ));

CREATE POLICY "Manage report items"
    ON public.daily_activity_report_items FOR ALL
    USING (EXISTS (
        SELECT 1 FROM public.daily_activity_reports r
        WHERE r.id = report_id AND (r.user_id = auth.uid() OR is_admin())
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.daily_activity_reports r
        WHERE r.id = report_id AND (r.user_id = auth.uid() OR is_admin())
    ));

CREATE POLICY "View report photos"
    ON public.daily_activity_report_photos FOR SELECT
    USING (EXISTS (
        SELECT 1 FROM public.daily_activity_reports r
        WHERE r.id = report_id AND (r.user_id = auth.uid() OR is_admin())
    ));

CREATE POLICY "Manage report photos"
    ON public.daily_activity_report_photos FOR ALL
    USING (EXISTS (
        SELECT 1 FROM public.daily_activity_reports r
        WHERE r.id = report_id AND (r.user_id = auth.uid() OR is_admin())
    ))
    WITH CHECK (EXISTS (
        SELECT 1 FROM public.daily_activity_reports r
        WHERE r.id = report_id AND (r.user_id = auth.uid() OR is_admin())
    ));

-- Storage: subir/leer cualquier autenticado; eliminar el dueño del reporte o admin
CREATE POLICY "Valid users can upload report photos"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'activity-report-photos'
        AND auth.uid() IS NOT NULL
    );

CREATE POLICY "Authenticated users can view report photos"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'activity-report-photos'
        AND auth.uid() IS NOT NULL
    );

CREATE POLICY "Owner or admin can delete report photos"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'activity-report-photos'
        AND (
            public.is_admin()
            OR EXISTS (
                SELECT 1 FROM public.daily_activity_report_photos p
                JOIN public.daily_activity_reports r ON r.id = p.report_id
                WHERE p.file_path = name AND r.user_id = auth.uid()
            )
        )
    );

-- Índices
CREATE INDEX IF NOT EXISTS idx_daily_reports_user_date
    ON public.daily_activity_reports (user_id, report_date);
CREATE INDEX IF NOT EXISTS idx_daily_reports_status
    ON public.daily_activity_reports (status);
CREATE INDEX IF NOT EXISTS idx_daily_reports_template
    ON public.daily_activity_reports (template_id);
CREATE INDEX IF NOT EXISTS idx_activity_template_items_template
    ON public.activity_report_template_items (template_id);
CREATE INDEX IF NOT EXISTS idx_report_items_report
    ON public.daily_activity_report_items (report_id);
CREATE INDEX IF NOT EXISTS idx_report_photos_report
    ON public.daily_activity_report_photos (report_id);

-- Triggers updated_at
CREATE OR REPLACE TRIGGER update_activity_report_templates_updated_at
    BEFORE UPDATE ON public.activity_report_templates
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE TRIGGER update_daily_activity_reports_updated_at
    BEFORE UPDATE ON public.daily_activity_reports
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();
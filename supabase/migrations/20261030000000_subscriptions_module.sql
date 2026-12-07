-- ============================================================================
-- Módulo de Gestión de Servicios (suscripciones, dominios, licencias, SaaS)
-- Fase B: tablas, índices, RLS, seeds y bucket de adjuntos.
-- Roles vigentes: owner/admin (gestión+config), tecnico (operativa), read_only
-- y auditor (consulta). Usa los helpers existentes is_admin() e
-- is_technician_or_admin() (migraciones 20261028000000 / 20261029000006).
-- Cancelación = cambio de estado; jamás se elimina el registro histórico.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Tipos enum
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_estado') THEN
    CREATE TYPE public.subscription_estado AS ENUM (
      'activa', 'proxima_vencer', 'pendiente_renovacion', 'vencida',
      'suspendida', 'cancelada'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_periodicidad') THEN
    CREATE TYPE public.subscription_periodicidad AS ENUM (
      'mensual', 'bimestral', 'trimestral', 'semestral', 'anual', 'bienal', 'personalizada'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_pago_status') THEN
    CREATE TYPE public.subscription_pago_status AS ENUM (
      'pendiente', 'realizado', 'vencido', 'cancelado'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_adjunto_tipo') THEN
    CREATE TYPE public.subscription_adjunto_tipo AS ENUM (
      'contrato', 'factura', 'comprobante', 'documento'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_evento') THEN
    CREATE TYPE public.subscription_evento AS ENUM (
      'suscripcion_creada', 'proxima_vencer', 'vencida', 'renovacion_confirmada',
      'pago_registrado', 'pago_pendiente', 'pago_vencido', 'cancelada',
      'cambio_proveedor', 'cambio_importe', 'error_notificacion'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_canal') THEN
    CREATE TYPE public.subscription_canal AS ENUM ('email', 'slack');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'subscription_notif_estado') THEN
    CREATE TYPE public.subscription_notif_estado AS ENUM (
      'pendiente', 'enviado', 'fallido', 'reintentando', 'cancelado'
    );
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2) Categorías
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT,
  orden INT NOT NULL DEFAULT 0,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- 3) Proveedores de servicios (tabla propia; FK opcional a suppliers existente)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  razon_social TEXT,
  contacto_nombre TEXT,
  contacto_email TEXT,
  contacto_telefono TEXT,
  url_panel TEXT,
  notas TEXT,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscription_providers_activo
  ON public.subscription_providers(activo) WHERE activo = true;

-- ---------------------------------------------------------------------------
-- 4) Suscripciones / servicios recurrentes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  categoria_id UUID REFERENCES public.subscription_categories(id) ON DELETE SET NULL,
  proveedor_id UUID REFERENCES public.subscription_providers(id) ON DELETE SET NULL,
  descripcion TEXT,
  url_panel TEXT,
  cuenta TEXT,
  responsable_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  business_unit_id UUID REFERENCES public.business_units(id) ON DELETE SET NULL,
  estado public.subscription_estado NOT NULL DEFAULT 'activa',
  fecha_contratacion DATE,
  fecha_inicio DATE,
  fecha_vencimiento DATE,
  fecha_proxima_renovacion DATE,
  periodicidad public.subscription_periodicidad NOT NULL DEFAULT 'anual',
  dias_periodicidad INT, -- solo periodicidad 'personalizada' (ej. 45 días)
  importe NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (importe >= 0),
  moneda CHAR(3) NOT NULL DEFAULT 'MXN',
  impuestos_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (impuestos_pct >= 0),
  metodo_pago TEXT,
  proximo_cargo DATE,
  renovacion_automatica BOOLEAN NOT NULL DEFAULT false,
  periodo_cancelacion_dias INT,
  referencia_contrato TEXT,
  observaciones TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_vencimiento ON public.subscriptions(fecha_vencimiento);
CREATE INDEX IF NOT EXISTS idx_subscriptions_renovacion ON public.subscriptions(fecha_proxima_renovacion);
CREATE INDEX IF NOT EXISTS idx_subscriptions_estado ON public.subscriptions(estado);
CREATE INDEX IF NOT EXISTS idx_subscriptions_proveedor ON public.subscriptions(proveedor_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_categoria ON public.subscriptions(categoria_id);

-- ---------------------------------------------------------------------------
-- 5) Historial de pagos (independiente; no genérico automático)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  pago_status public.subscription_pago_status NOT NULL DEFAULT 'pendiente',
  fecha_pago DATE,
  importe NUMERIC(12,2) NOT NULL CHECK (importe >= 0),
  moneda CHAR(3) NOT NULL DEFAULT 'MXN',
  periodo_desde DATE,
  periodo_hasta DATE,
  metodo_pago TEXT,
  referencia TEXT,
  usuario_registro UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Un mismo periodo cubierto no se registra dos veces (salvo pagos cancelados)
  CONSTRAINT uq_subscription_pago_periodo
    UNIQUE NULLS NOT DISTINCT (subscription_id, periodo_desde, periodo_hasta)
    DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT ck_pago_periodo CHECK (
    periodo_hasta IS NULL OR periodo_desde IS NULL OR periodo_hasta >= periodo_desde
  )
);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_sub ON public.subscription_payments(subscription_id);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_fecha ON public.subscription_payments(fecha_pago DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_payments_status ON public.subscription_payments(pago_status);

-- ---------------------------------------------------------------------------
-- 6) Adjuntos (bucket privado subscription-attachments)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES public.subscriptions(id) ON DELETE CASCADE,
  payment_id UUID REFERENCES public.subscription_payments(id) ON DELETE SET NULL,
  tipo public.subscription_adjunto_tipo NOT NULL DEFAULT 'documento',
  file_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT,
  storage_path TEXT NOT NULL,
  storage_backend TEXT NOT NULL DEFAULT 'supabase' CHECK (storage_backend IN ('supabase','cloudinary')),
  external_url TEXT,
  subido_por UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscription_attachments_sub ON public.subscription_attachments(subscription_id);

-- ---------------------------------------------------------------------------
-- 7) Configuración de notificaciones
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.subscription_senders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  direccion TEXT NOT NULL UNIQUE,
  uso TEXT NOT NULL DEFAULT 'notificaciones_suscripciones',
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.subscription_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  area TEXT,
  tipos_evento public.subscription_evento[] NOT NULL DEFAULT '{}',
  categorias UUID[] NOT NULL DEFAULT '{}', -- vacío = todas
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscription_recipients_activo
  ON public.subscription_recipients(activo) WHERE activo = true;

CREATE TABLE IF NOT EXISTS public.subscription_notification_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  evento public.subscription_evento NOT NULL,
  dias_anticipacion INT, -- solo 'proxima_vencer'; NULL en 'vencida' = recordatorio diario
  categorias UUID[] NOT NULL DEFAULT '{}', -- vacío = todas
  canales public.subscription_canal[] NOT NULL DEFAULT '{email,slack}',
  recipients UUID[] NOT NULL DEFAULT '{}', -- vacío = destinatarios por tabla + admins
  activo BOOLEAN NOT NULL DEFAULT true,
  prioridad INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_regla_anticipacion CHECK (
    dias_anticipacion IS NULL OR dias_anticipacion >= 0
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_subscription_rules_evento_anticipacion
  ON public.subscription_notification_rules(evento, COALESCE(dias_anticipacion, -1));

CREATE TABLE IF NOT EXISTS public.subscription_notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  evento public.subscription_evento NOT NULL,
  canal public.subscription_canal NOT NULL,
  asunto TEXT,
  titulo TEXT,
  cuerpo TEXT NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Una plantilla activa por evento/canal
  UNIQUE NULLS NOT DISTINCT (evento, canal)
);

-- Settings singleton
CREATE TABLE IF NOT EXISTS public.subscription_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  zona_horaria TEXT NOT NULL DEFAULT 'America/Mexico_City',
  canal_email BOOLEAN NOT NULL DEFAULT true,
  canal_slack BOOLEAN NOT NULL DEFAULT true,
  eventos_activos public.subscription_evento[] NOT NULL DEFAULT '{}',
  default_sender_id UUID REFERENCES public.subscription_senders(id) ON DELETE SET NULL,
  actualizado_por UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Log de notificaciones (dedupe por clave única; escritura solo backend)
CREATE TABLE IF NOT EXISTS public.subscription_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key TEXT NOT NULL UNIQUE,
  subscription_id UUID REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  rule_id UUID REFERENCES public.subscription_notification_rules(id) ON DELETE SET NULL,
  evento public.subscription_evento NOT NULL,
  canal public.subscription_canal NOT NULL,
  destinatario TEXT,
  asunto TEXT,
  fecha_objetivo DATE,
  fecha_generada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fecha_enviada TIMESTAMPTZ,
  estado public.subscription_notif_estado NOT NULL DEFAULT 'pendiente',
  respuesta TEXT,
  intentos INT NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  proximo_reintento TIMESTAMPTZ,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subscription_logs_estado ON public.subscription_notification_logs(estado, proximo_reintento);
CREATE INDEX IF NOT EXISTS idx_subscription_logs_fecha ON public.subscription_notification_logs(fecha_generada DESC);
CREATE INDEX IF NOT EXISTS idx_subscription_logs_sub ON public.subscription_notification_logs(subscription_id);

-- Historial de ejecuciones del proceso programado (idempotencia por fecha)
CREATE TABLE IF NOT EXISTS public.subscription_cron_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha_programada DATE NOT NULL UNIQUE,
  inicio TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fin TIMESTAMPTZ,
  estado TEXT NOT NULL DEFAULT 'en_proceso',
  procesadas INT NOT NULL DEFAULT 0,
  alertas_generadas INT NOT NULL DEFAULT 0,
  emails_enviados INT NOT NULL DEFAULT 0,
  slack_enviados INT NOT NULL DEFAULT 0,
  fallos INT NOT NULL DEFAULT 0,
  error TEXT,
  detalle JSONB
);

-- ---------------------------------------------------------------------------
-- 8) updated_at automático
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.subscription_touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;
SET search_path = public;

DROP TRIGGER IF EXISTS trg_subscriptions_updated_at ON public.subscriptions;
CREATE TRIGGER trg_subscriptions_updated_at BEFORE UPDATE ON public.subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.subscription_touch_updated_at();
DROP TRIGGER IF EXISTS trg_subscription_pay_updated_at ON public.subscription_payments;
CREATE TRIGGER trg_subscription_pay_updated_at BEFORE UPDATE ON public.subscription_payments
  FOR EACH ROW EXECUTE FUNCTION public.subscription_touch_updated_at();
DROP TRIGGER IF EXISTS trg_subscription_cat_updated_at ON public.subscription_categories;
CREATE TRIGGER trg_subscription_cat_updated_at BEFORE UPDATE ON public.subscription_categories
  FOR EACH ROW EXECUTE FUNCTION public.subscription_touch_updated_at();
DROP TRIGGER IF EXISTS trg_subscription_prov_updated_at ON public.subscription_providers;
CREATE TRIGGER trg_subscription_prov_updated_at BEFORE UPDATE ON public.subscription_providers
  FOR EACH ROW EXECUTE FUNCTION public.subscription_touch_updated_at();
DROP TRIGGER IF EXISTS trg_subscription_rules_updated_at ON public.subscription_notification_rules;
CREATE TRIGGER trg_subscription_rules_updated_at BEFORE UPDATE ON public.subscription_notification_rules
  FOR EACH ROW EXECUTE FUNCTION public.subscription_touch_updated_at();
DROP TRIGGER IF EXISTS trg_subscription_settings_updated_at ON public.subscription_settings;
CREATE TRIGGER trg_subscription_settings_updated_at BEFORE UPDATE ON public.subscription_settings
  FOR EACH ROW EXECUTE FUNCTION public.subscription_touch_updated_at();

-- ---------------------------------------------------------------------------
-- 9) RLS
-- ---------------------------------------------------------------------------
ALTER TABLE public.subscription_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_senders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_notification_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_cron_runs ENABLE ROW LEVEL SECURITY;

-- Catálogos: consulta autenticada, modificación solo admin/owner
DROP POLICY IF EXISTS sub_cat_select ON public.subscription_categories;
CREATE POLICY sub_cat_select ON public.subscription_categories
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_cat_write ON public.subscription_categories;
CREATE POLICY sub_cat_write ON public.subscription_categories
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sub_prov_select ON public.subscription_providers;
CREATE POLICY sub_prov_select ON public.subscription_providers
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_prov_write ON public.subscription_providers;
CREATE POLICY sub_prov_write ON public.subscription_providers
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Suscripciones: lectura autenticada; operativa técnico/admin/owner; borrar solo admin
DROP POLICY IF EXISTS sub_select ON public.subscriptions;
CREATE POLICY sub_select ON public.subscriptions
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_insert ON public.subscriptions;
CREATE POLICY sub_insert ON public.subscriptions
  FOR INSERT TO authenticated WITH CHECK (public.is_technician_or_admin());
DROP POLICY IF EXISTS sub_update ON public.subscriptions;
CREATE POLICY sub_update ON public.subscriptions
  FOR UPDATE TO authenticated USING (public.is_technician_or_admin())
  WITH CHECK (public.is_technician_or_admin());
DROP POLICY IF EXISTS sub_delete ON public.subscriptions;
CREATE POLICY sub_delete ON public.subscriptions
  FOR DELETE TO authenticated USING (public.is_admin());

-- Pagos: lectura autenticada; escritura técnico/admin/owner
DROP POLICY IF EXISTS sub_pay_select ON public.subscription_payments;
CREATE POLICY sub_pay_select ON public.subscription_payments
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_pay_write ON public.subscription_payments;
CREATE POLICY sub_pay_write ON public.subscription_payments
  FOR ALL TO authenticated USING (public.is_technician_or_admin())
  WITH CHECK (public.is_technician_or_admin());

-- Adjuntos: lectura autenticada; alta/baja técnico/admin/owner
DROP POLICY IF EXISTS sub_att_select ON public.subscription_attachments;
CREATE POLICY sub_att_select ON public.subscription_attachments
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_att_write ON public.subscription_attachments;
CREATE POLICY sub_att_write ON public.subscription_attachments
  FOR ALL TO authenticated USING (public.is_technician_or_admin())
  WITH CHECK (public.is_technician_or_admin());

-- Configuración (remitentes, destinatarios, reglas, plantillas, settings) solo admin/owner
DROP POLICY IF EXISTS sub_senders_select ON public.subscription_senders;
CREATE POLICY sub_senders_select ON public.subscription_senders
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_senders_write ON public.subscription_senders;
CREATE POLICY sub_senders_write ON public.subscription_senders
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sub_recips_select ON public.subscription_recipients;
CREATE POLICY sub_recips_select ON public.subscription_recipients
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_recips_write ON public.subscription_recipients;
CREATE POLICY sub_recips_write ON public.subscription_recipients
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sub_rules_select ON public.subscription_notification_rules;
CREATE POLICY sub_rules_select ON public.subscription_notification_rules
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_rules_write ON public.subscription_notification_rules;
CREATE POLICY sub_rules_write ON public.subscription_notification_rules
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sub_templates_select ON public.subscription_notification_templates;
CREATE POLICY sub_templates_select ON public.subscription_notification_templates
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_templates_write ON public.subscription_notification_templates;
CREATE POLICY sub_templates_write ON public.subscription_notification_templates
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS sub_settings_select ON public.subscription_settings;
CREATE POLICY sub_settings_select ON public.subscription_settings
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_settings_write ON public.subscription_settings;
CREATE POLICY sub_settings_write ON public.subscription_settings
  FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Logs y ejecuciones cron: solo lectura para autenticados; la escritura la
-- hace el backend (service_role), que omite RLS por diseño.
DROP POLICY IF EXISTS sub_logs_select ON public.subscription_notification_logs;
CREATE POLICY sub_logs_select ON public.subscription_notification_logs
  FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS sub_runs_select ON public.subscription_cron_runs;
CREATE POLICY sub_runs_select ON public.subscription_cron_runs
  FOR SELECT TO authenticated USING (true);

-- ---------------------------------------------------------------------------
-- 10) Bucket privado de adjuntos
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('subscription-attachments', 'subscription-attachments', false, 10485760)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "subscription_attachments_select" ON storage.objects;
CREATE POLICY "subscription_attachments_select" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'subscription-attachments');

DROP POLICY IF EXISTS "subscription_attachments_insert" ON storage.objects;
CREATE POLICY "subscription_attachments_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'subscription-attachments');

DROP POLICY IF EXISTS "subscription_attachments_update" ON storage.objects;
CREATE POLICY "subscription_attachments_update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'subscription-attachments')
  WITH CHECK (bucket_id = 'subscription-attachments');

DROP POLICY IF EXISTS "subscription_attachments_delete" ON storage.objects;
CREATE POLICY "subscription_attachments_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'subscription-attachments');

-- ---------------------------------------------------------------------------
-- 11) Seeds
-- ---------------------------------------------------------------------------
INSERT INTO public.subscription_categories (nombre, orden) VALUES
  ('Dominios', 1),
  ('Hosting', 2),
  ('Certificados SSL', 3),
  ('Licencias de software', 4),
  ('Servicios SaaS', 5),
  ('Cloud e infraestructura', 6),
  ('Servidores y VPS', 7),
  ('Telecomunicaciones', 8),
  ('Seguridad informática', 9),
  ('Plataformas de terceros', 10),
  ('Mantenimiento', 11),
  ('Otros', 12)
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO public.subscription_settings (id, eventos_activos) VALUES (
  1,
  ARRAY[
    'suscripcion_creada'::public.subscription_evento,
    'proxima_vencer'::public.subscription_evento,
    'vencida'::public.subscription_evento,
    'renovacion_confirmada'::public.subscription_evento,
    'pago_registrado'::public.subscription_evento,
    'pago_pendiente'::public.subscription_evento,
    'pago_vencido'::public.subscription_evento,
    'cancelada'::public.subscription_evento,
    'cambio_proveedor'::public.subscription_evento,
    'cambio_importe'::public.subscription_evento,
    'error_notificacion'::public.subscription_evento
  ]
) ON CONFLICT (id) DO NOTHING;

-- Reglas de anticipación iniciales (90/60/30/15/7/3/1/0/diario post-vencimiento)
INSERT INTO public.subscription_notification_rules
  (evento, dias_anticipacion, nombre, prioridad)
VALUES
  ('proxima_vencer', 90, 'Aviso 90 días antes del vencimiento', 110),
  ('proxima_vencer', 60, 'Aviso 60 días antes del vencimiento', 100),
  ('proxima_vencer', 30, 'Aviso 30 días antes del vencimiento', 90),
  ('proxima_vencer', 15, 'Aviso 15 días antes del vencimiento', 80),
  ('proxima_vencer', 7,  'Aviso 7 días antes del vencimiento', 70),
  ('proxima_vencer', 3,  'Aviso 3 días antes del vencimiento', 60),
  ('proxima_vencer', 1,  'Aviso 1 día antes del vencimiento', 50),
  ('proxima_vencer', 0,  'Aviso el día del vencimiento', 40),
  ('vencida', NULL, 'Recordatorio diario por vencida', 30)
ON CONFLICT DO NOTHING;

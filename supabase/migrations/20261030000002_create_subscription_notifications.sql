-- Recuperada del historial remoto de Supabase el 2026-11-07.
-- Esta migración se había aplicado manualmente (Dashboard/SQL Editor) sin
-- estar presente en el repositorio local. Se conserva el SQL original para
-- alinear el historial de migraciones y permitir `supabase db push`.

-- Módulo: Gestión de Servicios
-- Tablas del sistema de notificaciones (configuración, reglas,
-- plantillas, logs e historial de ejecuciones).
--
-- Seguridad NOTA: NO se almacenan tokens ni URLs de Slack en estas tablas.
-- La URL del incoming webhook se guarda en vault.decrypted_secrets; aquí
-- solo referenciamos su nombre (webhook_secret_name). Ídem para la API
-- de Resend, que se sigue leyendo de la env var RESEND_API_KEY.

-- ============================================================
-- subscription_senders (remitentes de correo)
-- Solo metadatos: el envío real reutiliza RESEND_API_KEY y FROM_EMAIL.
-- El email del remitente debe verificarlo el admin en Resend.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_senders (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre     TEXT NOT NULL,
    email      TEXT NOT NULL,
    tipo_uso   TEXT NOT NULL DEFAULT 'notificaciones',
    activo     BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subscription_senders_email_valid CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

CREATE UNIQUE INDEX IF NOT EXISTS subscription_senders_email_key
    ON public.subscription_senders (lower(email));

-- ============================================================
-- subscription_recipients (destinatarios dinámicos)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_recipients (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre         TEXT NOT NULL,
    email          TEXT NOT NULL,
    area           TEXT,
    tipos_evento   TEXT[] NOT NULL DEFAULT '{}',
    categorias_ids UUID[] NOT NULL DEFAULT '{}',
    activo         BOOLEAN NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subscription_recipients_email_valid CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);

CREATE UNIQUE INDEX IF NOT EXISTS subscription_recipients_email_key
    ON public.subscription_recipients (lower(email));

-- ============================================================
-- subscription_notification_rules (reglas de anticipación/eventos)
-- categorias_ids vacío = aplica a todas las categorías
-- destinatario_ids vacío con canal email = sin destinatarios (no envía email)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_notification_rules (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre           TEXT NOT NULL,
    evento           TEXT NOT NULL,
    dias_anticipacion INTEGER CHECK (dias_anticipacion IS NULL OR dias_anticipacion >= 0),
    categorias_ids   UUID[] NOT NULL DEFAULT '{}',
    canales          TEXT[] NOT NULL DEFAULT '{}',
    destinatario_ids UUID[] NOT NULL DEFAULT '{}',
    prioridad        INTEGER NOT NULL DEFAULT 5,
    activo           BOOLEAN NOT NULL DEFAULT true,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subscription_rules_evento_valid CHECK (
        evento IN (
            'suscripcion_creada', 'proxima_vencer', 'renovacion_proxima',
            'servicio_vencido', 'renovacion_confirmada', 'pago_registrado',
            'pago_pendiente', 'pago_vencido', 'servicio_cancelado',
            'cambio_proveedor', 'cambio_importe', 'error_notificacion'
        )
    ),
    CONSTRAINT subscription_rules_canales_valid CHECK (
        canales <@ ARRAY['email'::text, 'slack'::text]
    ),
    CONSTRAINT subscription_rules_dias_solo_anticipacion CHECK (
        dias_anticipacion IS NULL OR
        evento IN ('proxima_vencer', 'renovacion_proxima', 'pago_pendiente', 'pago_vencido')
    )
);

CREATE INDEX IF NOT EXISTS idx_subscription_rules_activo
    ON public.subscription_notification_rules (activo, evento);

-- ============================================================
-- subscription_slack_channels (canales de Slack)
-- La URL del webhook vive en vault.decrypted_secrets; solo referenciamos
-- su nombre. Nunca almacenar la URL aquí ni exponerla al cliente.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_slack_channels (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre_descriptivo  TEXT NOT NULL,
    canal               TEXT NOT NULL,
    webhook_secret_name TEXT NOT NULL,
    tipos_evento        TEXT[] NOT NULL DEFAULT '{}',
    categorias_ids      UUID[] NOT NULL DEFAULT '{}',
    activo              BOOLEAN NOT NULL DEFAULT true,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subscription_slack_channels_canal_valid CHECK (
        char_length(canal) > 0
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS subscription_slack_channels_canal_key
    ON public.subscription_slack_channels (canal);

-- ============================================================
-- subscription_notification_templates (plantillas)
-- Solo texto plano con variables {{variable}}; no admite HTML/JS.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_notification_templates (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nombre     TEXT NOT NULL,
    evento     TEXT NOT NULL,
    canal      TEXT NOT NULL,
    asunto     TEXT,
    titulo     TEXT,
    cuerpo     TEXT NOT NULL,
    activo     BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subscription_templates_canal_valid CHECK (canal IN ('email', 'slack')),
    CONSTRAINT subscription_templates_asunto_valid CHECK (
        canal <> 'email' OR asunto IS NOT NULL
    ),
    CONSTRAINT subscription_templates_evento_canal_key UNIQUE (evento, canal)
);

-- ============================================================
-- subscription_notification_logs (historial/envíos)
-- Dedup: UNIQUE(subscription_id, evento, canal, destinatario, fecha_objetivo)
-- La fecha_objetivo identifica la "instancia" del evento (p. ej. la fecha de
-- vencimiento de la que trata la alerta), evitando notificaciones duplicadas.
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_notification_logs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id   UUID REFERENCES public.subscriptions ON DELETE SET NULL,
    subscription_nombre TEXT,
    regla_id          UUID REFERENCES public.subscription_notification_rules ON DELETE SET NULL,
    evento            TEXT NOT NULL,
    canal             TEXT NOT NULL,
    destinatario      TEXT NOT NULL,
    fecha_objetivo    DATE,
    fecha_generada    TIMESTAMPTZ NOT NULL DEFAULT now(),
    fecha_enviada     TIMESTAMPTZ,
    estado            TEXT NOT NULL DEFAULT 'pendiente',
    respuesta         TEXT,
    intentos          INTEGER NOT NULL DEFAULT 0,
    max_intentos      INTEGER NOT NULL DEFAULT 3,
    error             TEXT,
    last_attempt_at   TIMESTAMPTZ,
    next_retry_at     TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT subscription_logs_canal_valid CHECK (canal IN ('email', 'slack')),
    CONSTRAINT subscription_logs_estado_valid CHECK (
        estado IN ('pendiente', 'enviado', 'fallido', 'reintentando', 'cancelado')
    ),
    CONSTRAINT subscription_logs_intentos_valid CHECK (intentos >= 0),
    CONSTRAINT subscription_logs_dedup_key UNIQUE (subscription_id, evento, canal, destinatario, fecha_objetivo)
);

CREATE INDEX IF NOT EXISTS idx_subscription_logs_estado
    ON public.subscription_notification_logs (estado, next_retry_at NULLS FIRST)
    WHERE estado IN ('pendiente', 'fallido', 'reintentando');

CREATE INDEX IF NOT EXISTS idx_subscription_logs_subscription
    ON public.subscription_notification_logs (subscription_id);

CREATE INDEX IF NOT EXISTS idx_subscription_logs_fecha_generada
    ON public.subscription_notification_logs (fecha_generada DESC);

-- ============================================================
-- subscription_cron_runs (historial de ejecuciones del job)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.subscription_cron_runs (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    started_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at               TIMESTAMPTZ,
    suscripciones_evaluadas   INTEGER NOT NULL DEFAULT 0,
    notificaciones_generadas  INTEGER NOT NULL DEFAULT 0,
    envios_ok                 INTEGER NOT NULL DEFAULT 0,
    envios_fallidos           INTEGER NOT NULL DEFAULT 0,
    errores                   TEXT,
    estado                    TEXT NOT NULL DEFAULT 'ok',
    CONSTRAINT subscription_cron_runs_estado_valid CHECK (
        estado IN ('ok', 'parcial', 'error')
    )
);

CREATE INDEX IF NOT EXISTS idx_subscription_cron_runs_started
    ON public.subscription_cron_runs (started_at DESC);

-- Mantener updated_at en las tablas nuevas con el trigger del módulo
DO $triggers$
DECLARE
    t RECORD;
BEGIN
    FOR t IN
        SELECT unnest(ARRAY[
            'subscription_senders',
            'subscription_recipients',
            'subscription_notification_rules',
            'subscription_slack_channels',
            'subscription_notification_templates',
            'subscription_notification_logs'
        ]) AS tabla
    LOOP
        EXECUTE format(
            'DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;
             CREATE TRIGGER trg_%I_updated_at
             BEFORE UPDATE ON public.%I
             FOR EACH ROW EXECUTE FUNCTION public.subscription_set_updated_at();',
            t.tabla, t.tabla, t.tabla, t.tabla
        );
    END LOOP;
END;
$triggers$;

COMMENT ON COLUMN public.subscription_slack_channels.webhook_secret_name IS
    'Nombre del secreto en vault.decrypted_secrets que contiene la URL del incoming webhook de Slack. La URL NUNCA se almacena en esta tabla.';

COMMENT ON CONSTRAINT subscription_logs_dedup_key ON public.subscription_notification_logs IS
    'Previene notificaciones duplicadas por suscripción+evento+canal+destinatario+fecha objetivo.';

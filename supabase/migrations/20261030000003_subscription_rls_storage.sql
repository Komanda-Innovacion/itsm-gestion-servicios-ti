-- Recuperada del historial remoto de Supabase el 2026-11-07.
-- Esta migración se había aplicado manualmente (Dashboard/SQL Editor) sin
-- estar presente en el repositorio local. Se conserva el SQL original para
-- alinear el historial de migraciones y permitir `supabase db push`.

-- Módulo: Gestión de Servicios
-- Seguridad: RLS para todas las tablas del módulo + bucket privado
-- de Storage para documentos de suscripciones.
--
-- Matriz aprobada: solo owner y admin acceden al módulo (el helper
-- is_admin() reconoce ambos tras la migración owner_role_sync).
-- validación SIEMPRE en backend; ningún acceso a técnico ni read_only.

-- ============================================================
-- RLS tablas núcleo
-- ============================================================
DO $rls$
DECLARE
    t RECORD;
BEGIN
    FOR t IN
        SELECT unnest(ARRAY[
            'subscription_categories',
            'subscription_providers',
            'subscriptions',
            'subscription_history',
            'subscription_payments',
            'subscription_attachments',
            'subscription_senders',
            'subscription_recipients',
            'subscription_notification_rules',
            'subscription_slack_channels',
            'subscription_notification_templates',
            'subscription_notification_logs',
            'subscription_cron_runs'
        ]) AS tabla
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t.tabla);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', t.tabla);

        EXECUTE format(
            'DROP POLICY IF EXISTS "subscription_admins_all" ON public.%I;
             CREATE POLICY "subscription_admins_all"
             ON public.%I FOR ALL
             TO authenticated
             USING (public.is_admin())
              WITH CHECK (public.is_admin());',
            t.tabla, t.tabla
        );
    END LOOP;
END;
$rls$;

-- ============================================================
-- Bucket privado para documentos (contratos, facturas, comprobantes)
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('subscription-documents', 'subscription-documents', false, 26214400) -- 25 MB
ON CONFLICT (id) DO UPDATE
SET public = false, file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS "subscription_docs_select" ON storage.objects;

CREATE POLICY "subscription_docs_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
    bucket_id = 'subscription-documents'
    AND public.is_admin()
);

DROP POLICY IF EXISTS "subscription_docs_insert" ON storage.objects;

CREATE POLICY "subscription_docs_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'subscription-documents'
    AND public.is_admin()
);

DROP POLICY IF EXISTS "subscription_docs_delete" ON storage.objects;

CREATE POLICY "subscription_docs_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
    bucket_id = 'subscription-documents'
    AND public.is_admin()
);

COMMENT ON TABLE public.subscriptions IS
    'Suscripciones y servicios recurrentes del ITSM. Estado "vencida/por_vencer" es derivado (fecha_vencimiento), no una columna. Borrado lógico con deleted_at.';

COMMENT ON TABLE public.subscription_history IS
    'Auditoría automática de cambios (trigger log_subscription_history). No se elimina nunca; refleja la vida completa de la suscripción incluso si es cancelada.';

COMMENT ON TABLE public.subscription_payments IS
    'Pagos y renovaciones. Los pagos NUNCA se generan automáticamente al llegar la fecha de renovación: se registran manualmente.';

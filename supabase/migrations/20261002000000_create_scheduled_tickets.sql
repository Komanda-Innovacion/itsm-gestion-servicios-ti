-- Recuperada del historial remoto de Supabase el 2026-11-07.
-- Esta migración se había aplicado manualmente (Dashboard/SQL Editor) sin
-- estar presente en el repositorio local. Se conserva el SQL original para
-- alinear el historial de migraciones y permitir `supabase db push`.

-- Programación de creación de tickets (una vez + recurrente)
-- Tabla separada de `tickets`: los borradores futuros NO deben contaminar
-- KPIs/MTTR/SLA, el listado ni el Realtime de Tickets.tsx.
-- Se materializan en `tickets` cuando el cron dispara la Edge Function.

CREATE TABLE IF NOT EXISTS public.scheduled_tickets (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mode        TEXT NOT NULL DEFAULT 'once'
                CHECK (mode IN ('once', 'recurring')),
    recurrence  TEXT
                CHECK (recurrence IN ('daily', 'weekly', 'monthly')),
    scheduled_at TIMESTAMPTZ,
    next_run_at  TIMESTAMPTZ NOT NULL,
    payload      JSONB NOT NULL,
    status       TEXT NOT NULL DEFAULT 'scheduled'
                CHECK (status IN ('scheduled', 'processing', 'paused', 'completed', 'cancelled')),
    last_run_at  TIMESTAMPTZ,
    last_error   TEXT,
    run_count    INTEGER NOT NULL DEFAULT 0,
    created_by   UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT scheduled_tickets_mode_fields CHECK (
        (mode = 'once' AND recurrence IS NULL)
        OR (mode = 'recurring' AND recurrence IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_scheduled_tickets_due
    ON public.scheduled_tickets (next_run_at)
    WHERE status = 'scheduled';

CREATE INDEX IF NOT EXISTS idx_scheduled_tickets_created_by
    ON public.scheduled_tickets (created_by);

-- Trigger para mantener updated_at
CREATE OR REPLACE FUNCTION public.set_scheduled_tickets_updated_at()
RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_scheduled_tickets_updated_at ON public.scheduled_tickets;

CREATE TRIGGER trg_scheduled_tickets_updated_at
BEFORE UPDATE ON public.scheduled_tickets
FOR EACH ROW EXECUTE FUNCTION public.set_scheduled_tickets_updated_at();

-- ============================================================
-- RLS
-- ============================================================
ALTER TABLE public.scheduled_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can manage scheduled tickets" ON public.scheduled_tickets;

CREATE POLICY "Admins can manage scheduled tickets"
ON public.scheduled_tickets FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Technicians can view own scheduled tickets" ON public.scheduled_tickets;

CREATE POLICY "Technicians can view own scheduled tickets"
ON public.scheduled_tickets FOR SELECT
TO authenticated
USING (public.is_technician_or_admin() AND created_by = auth.uid());

DROP POLICY IF EXISTS "Technicians can schedule own tickets" ON public.scheduled_tickets;

CREATE POLICY "Technicians can schedule own tickets"
ON public.scheduled_tickets FOR INSERT
TO authenticated
WITH CHECK (public.is_technician_or_admin() AND (created_by = auth.uid() OR public.is_admin()));

DROP POLICY IF EXISTS "Technicians can update own scheduled tickets" ON public.scheduled_tickets;

CREATE POLICY "Technicians can update own scheduled tickets"
ON public.scheduled_tickets FOR UPDATE
TO authenticated
USING (public.is_technician_or_admin() AND (created_by = auth.uid() OR public.is_admin()))
WITH CHECK (public.is_technician_or_admin() AND (created_by = auth.uid() OR public.is_admin()));

-- ============================================================
-- Claim atómico de programaciones vencidas
-- Evita que dos ejecuciones del cron (o un reintento concurrente)
-- materialicen los mismos tickets dos veces.
-- ============================================================
CREATE OR REPLACE FUNCTION public.claim_due_scheduled_tickets(p_limit INTEGER DEFAULT 20)
RETURNS SETOF public.scheduled_tickets
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
    WITH due AS (
        SELECT id
        FROM public.scheduled_tickets
        WHERE status = 'scheduled'
          AND next_run_at <= now()
        ORDER BY next_run_at
        LIMIT GREATEST(COALESCE(p_limit, 20), 1)
        FOR UPDATE SKIP LOCKED
    )
    UPDATE public.scheduled_tickets s
    SET status = 'processing'
    FROM due
    WHERE s.id = due.id
    RETURNING s.*;
$$;

REVOKE ALL ON FUNCTION public.claim_due_scheduled_tickets(INTEGER) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_due_scheduled_tickets(INTEGER) TO service_role;

COMMENT ON TABLE public.scheduled_tickets IS
    'Programaciones de creación de tickets (una vez o recurrente). El cron invoca process-scheduled-tickets, que reclama las vencidas y materializa tickets en `tickets`.';

-- ============================================================
-- Cron: cada 15 min (mismo intervalo que process-scheduled-newsletters)
-- ============================================================
DO $cron$
BEGIN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION WHEN OTHERS THEN NULL;
END
$$;

DO $cron$
DECLARE
    job_rec RECORD;

auth_header TEXT;

headers_json TEXT;

job_command TEXT;

BEGIN
    IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
        BEGIN
            SELECT 'Bearer ' || decrypted_secret INTO auth_header
            FROM vault.decrypted_secrets
            WHERE name = 'service_role_key'
            LIMIT 1;

EXCEPTION WHEN OTHERS THEN
            auth_header := NULL;

RAISE NOTICE 'vault.service_role_key no disponible: se invocará sin Authorization (verify_jwt = false)';

END;

headers_json := CASE
            WHEN auth_header IS NULL THEN '''Content-Type'': ''application/json'''
            ELSE '''Content-Type'': ''application/json'', ''Authorization'': ' || quote_literal(auth_header)
        END;

job_command := format($job$
            SET search_path = public, extensions;
            SELECT net.http_post(
                url := 'https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/process-scheduled-tickets',
                headers := jsonb_build_object(%s),
                body := jsonb_build_object('time', now())
            );
        $job$, headers_json);

FOR job_rec IN SELECT jobid FROM cron.job WHERE jobname = 'process-scheduled-tickets' LOOP
            PERFORM cron.unschedule(job_rec.jobid);

END LOOP;

PERFORM cron.schedule('process-scheduled-tickets', '*/15 * * * *', job_command);

ELSE
        RAISE NOTICE 'pg_cron no disponible: invoca process-scheduled-tickets manualmente o por cron externo';

END IF;

END
$cron$;

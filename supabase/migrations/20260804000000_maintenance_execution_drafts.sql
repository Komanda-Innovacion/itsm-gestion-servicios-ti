-- Mantenimiento: persistencia de avance (draft) durante la ejecución
-- Permite retomar la ejecución de un mantenimiento si el usuario sale de la vista
-- sin haber guardado el registro final.

-- Tiempo en el que inició la ejecución actual del schedule
ALTER TABLE public.maintenance_schedules
    ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;

COMMENT ON COLUMN public.maintenance_schedules.started_at IS
    'Timestamp en el que inició la ejecución actual del mantenimiento. Se resetea al completar/cancelar.';

-- Tabla de borradores de ejecución: guarda el progreso parcial del checklist
CREATE TABLE IF NOT EXISTS public.maintenance_drafts (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    schedule_id UUID NOT NULL REFERENCES public.maintenance_schedules(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    item_states JSONB NOT NULL DEFAULT '{}'::jsonb,
    general_notes TEXT,
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    last_saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (schedule_id)
);

ALTER TABLE public.maintenance_drafts ENABLE ROW LEVEL SECURITY;

-- Cualquier usuario autenticado puede ver sus propios drafts
CREATE POLICY "Users can view own drafts"
    ON public.maintenance_drafts FOR SELECT
    USING (auth.uid() = user_id);

-- Cualquier usuario autenticado puede gestionar sus propios drafts
CREATE POLICY "Users can manage own drafts"
    ON public.maintenance_drafts FOR ALL
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_maintenance_drafts_schedule
    ON public.maintenance_drafts(schedule_id);

CREATE INDEX IF NOT EXISTS idx_maintenance_drafts_user
    ON public.maintenance_drafts(user_id);

-- Trigger updated_at
CREATE OR REPLACE TRIGGER update_maintenance_drafts_updated_at
    BEFORE UPDATE ON public.maintenance_drafts
    FOR EACH ROW
    EXECUTE FUNCTION public.update_updated_at_column();

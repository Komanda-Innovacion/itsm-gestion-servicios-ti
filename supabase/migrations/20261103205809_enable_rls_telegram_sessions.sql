-- Recuperada del historial remoto de Supabase el 2026-11-07.
-- Esta migración se había aplicado manualmente (Dashboard/SQL Editor) sin
-- estar presente en el repositorio local. Se conserva el SQL original para
-- alinear el historial de migraciones y permitir `supabase db push`.

-- Enable RLS on telegram_sessions
    ALTER TABLE public.telegram_sessions ENABLE ROW LEVEL SECURITY;

    -- Policy: Only service role can manage telegram sessions (for bot operations)
    CREATE POLICY "Service role can manage telegram sessions"
    ON public.telegram_sessions
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

    -- Policy: Authenticated users can only view their own sessions (if we link sessions to users)
    -- For now, only service role has access since there's no user_id column;

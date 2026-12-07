-- Recuperada del historial remoto de Supabase el 2026-11-07.
-- Esta migración se había aplicado manualmente (Dashboard/SQL Editor) sin
-- estar presente en el repositorio local. Se conserva el SQL original para
-- alinear el historial de migraciones y permitir `supabase db push`.

-- Enable RLS on transfer_number_sequences
    ALTER TABLE public.transfer_number_sequences ENABLE ROW LEVEL SECURITY;

    -- Policy: Authenticated users can view transfer number sequences
    CREATE POLICY "Authenticated users can view transfer sequences"
    ON public.transfer_number_sequences
    FOR SELECT
    TO authenticated
    USING (true);

    -- Policy: Only admins can modify transfer number sequences
    CREATE POLICY "Admins can manage transfer sequences"
    ON public.transfer_number_sequences
    FOR ALL
    TO authenticated
    USING (is_admin())
    WITH CHECK (is_admin());

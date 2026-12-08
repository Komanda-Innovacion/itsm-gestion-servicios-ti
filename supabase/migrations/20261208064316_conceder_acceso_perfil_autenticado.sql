-- Las políticas RLS restringen las filas; estos privilegios habilitan las
-- operaciones que el cliente autenticado necesita sobre su propio perfil.
GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;

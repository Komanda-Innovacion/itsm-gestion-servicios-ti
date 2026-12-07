
-- Deshabilitar temporalmente RLS en la tabla profiles
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;

-- Crear una política muy permisiva para usuarios autenticados
-- (mantenemos una seguridad básica pero sin restricciones complejas)
CREATE POLICY "Allow authenticated users full access to profiles" 
  ON public.profiles 
  FOR ALL 
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Re-habilitar RLS con la nueva política permisiva
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

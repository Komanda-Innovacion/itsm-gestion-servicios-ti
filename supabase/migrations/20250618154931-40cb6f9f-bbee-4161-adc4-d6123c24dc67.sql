
-- Eliminar las políticas existentes que causan recursión
DROP POLICY IF EXISTS "Authenticated users can view profiles based on role" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "System can insert profiles on user creation" ON public.profiles;

-- Crear políticas más simples que eviten la recursión
CREATE POLICY "Users can view their own profile" 
  ON public.profiles 
  FOR SELECT 
  USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile" 
  ON public.profiles 
  FOR UPDATE 
  USING (auth.uid() = id);

CREATE POLICY "Users can insert their own profile" 
  ON public.profiles 
  FOR INSERT 
  WITH CHECK (auth.uid() = id);

-- Política especial para que los admins puedan ver todos los perfiles
CREATE POLICY "Admins can view all profiles" 
  ON public.profiles 
  FOR SELECT 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

-- Actualizar las políticas de otras tablas para usar verificación directa de email en lugar de la tabla profiles
DROP POLICY IF EXISTS "Only admins can modify suppliers" ON public.suppliers;
DROP POLICY IF EXISTS "Only admins can modify equipment types" ON public.equipment_types;
DROP POLICY IF EXISTS "Only admins can modify locations" ON public.locations;
DROP POLICY IF EXISTS "Only admins can modify business units" ON public.business_units;
DROP POLICY IF EXISTS "Only admins can modify purchases" ON public.purchases;
DROP POLICY IF EXISTS "Only admins can modify assets" ON public.assets;
DROP POLICY IF EXISTS "Only admins can modify toner tracking" ON public.toner_tracking;
DROP POLICY IF EXISTS "Only admins can modify invoice files" ON public.invoice_files;

-- Recrear políticas usando verificación directa de email para evitar recursión
CREATE POLICY "Only admins can modify suppliers" 
  ON public.suppliers 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

CREATE POLICY "Only admins can modify equipment types" 
  ON public.equipment_types 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

CREATE POLICY "Only admins can modify locations" 
  ON public.locations 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

CREATE POLICY "Only admins can modify business units" 
  ON public.business_units 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

CREATE POLICY "Only admins can modify purchases" 
  ON public.purchases 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

CREATE POLICY "Only admins can modify assets" 
  ON public.assets 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

CREATE POLICY "Only admins can modify toner tracking" 
  ON public.toner_tracking 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

CREATE POLICY "Only admins can modify invoice files" 
  ON public.invoice_files 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

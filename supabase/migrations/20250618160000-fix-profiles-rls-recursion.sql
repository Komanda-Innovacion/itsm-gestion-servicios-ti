
-- Drop the problematic policies first
DROP POLICY IF EXISTS "Authenticated users can view profiles based on role" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "System can insert profiles on user creation" ON public.profiles;

-- Create a security definer function to check admin role without recursion
CREATE OR REPLACE FUNCTION public.is_admin_user(user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = user_id AND p.role = 'admin'
  );
$$;

-- Create a security definer function to get current user role without recursion
CREATE OR REPLACE FUNCTION public.get_user_role(user_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT COALESCE(p.role, 'read_only') FROM public.profiles p WHERE p.id = user_id;
$$;

-- Now create the corrected RLS policies using the security definer functions
CREATE POLICY "Users can view profiles based on role" 
  ON public.profiles 
  FOR SELECT 
  USING (
    auth.uid() IS NOT NULL AND (
      -- Users can view their own profile
      auth.uid() = id OR
      -- Admins can view all profiles (using security definer function)
      public.is_admin_user(auth.uid())
    )
  );

CREATE POLICY "Users can update their own profile" 
  ON public.profiles 
  FOR UPDATE 
  USING (auth.uid() = id);

CREATE POLICY "System can insert profiles on user creation" 
  ON public.profiles 
  FOR INSERT 
  WITH CHECK (auth.uid() = id);

-- Update other policies to use the security definer function
DROP POLICY IF EXISTS "Only admins can modify suppliers" ON public.suppliers;
CREATE POLICY "Only admins can modify suppliers" 
  ON public.suppliers 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can modify equipment types" ON public.equipment_types;
CREATE POLICY "Only admins can modify equipment types" 
  ON public.equipment_types 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can modify locations" ON public.locations;
CREATE POLICY "Only admins can modify locations" 
  ON public.locations 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can modify business units" ON public.business_units;
CREATE POLICY "Only admins can modify business units" 
  ON public.business_units 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can modify purchases" ON public.purchases;
CREATE POLICY "Only admins can modify purchases" 
  ON public.purchases 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can modify assets" ON public.assets;
CREATE POLICY "Only admins can modify assets" 
  ON public.assets 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can modify toner tracking" ON public.toner_tracking;
CREATE POLICY "Only admins can modify toner tracking" 
  ON public.toner_tracking 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can modify invoice files" ON public.invoice_files;
CREATE POLICY "Only admins can modify invoice files" 
  ON public.invoice_files 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can view login history" ON public.login_history;
CREATE POLICY "Only admins can view login history" 
  ON public.login_history 
  FOR SELECT 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

DROP POLICY IF EXISTS "Only admins can view security events" ON public.security_events;
CREATE POLICY "Only admins can view security events" 
  ON public.security_events 
  FOR SELECT 
  USING (
    auth.uid() IS NOT NULL AND public.is_admin_user(auth.uid())
  );

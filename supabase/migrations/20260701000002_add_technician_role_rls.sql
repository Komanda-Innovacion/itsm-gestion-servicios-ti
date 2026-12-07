
-- Add RLS support for technician role
-- Técnicos can now modify assets, purchases, toner_tracking, and maintenance

-- Create is_admin() helper function without args (uses auth.uid()) if not exists
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role = 'admin'
  );
$$;

-- Create is_technician_or_admin() helper function
CREATE OR REPLACE FUNCTION public.is_technician_or_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.role IN ('admin', 'tecnico')
  );
$$;

-- ASSETS: allow técnicos to modify
DROP POLICY IF EXISTS "admins_can_modify_assets" ON public.assets;
CREATE POLICY "admins_can_modify_assets"
ON public.assets FOR ALL
USING (is_technician_or_admin())
WITH CHECK (is_technician_or_admin());

-- PURCHASES: allow técnicos to modify
DROP POLICY IF EXISTS "admins_can_modify_purchases" ON public.purchases;
CREATE POLICY "admins_can_modify_purchases"
ON public.purchases FOR ALL
USING (is_technician_or_admin())
WITH CHECK (is_technician_or_admin());

-- TONER_TRACKING: allow técnicos to modify
DROP POLICY IF EXISTS "admins_can_modify_toner_tracking" ON public.toner_tracking;
DROP POLICY IF EXISTS "Only admins can modify toner tracking" ON public.toner_tracking;
CREATE POLICY "admins_can_modify_toner_tracking"
ON public.toner_tracking FOR ALL
USING (is_technician_or_admin())
WITH CHECK (is_technician_or_admin());

-- MAINTENANCE_SCHEDULES: allow técnicos to manage
DROP POLICY IF EXISTS "Admins can manage schedules" ON public.maintenance_schedules;
CREATE POLICY "Admins can manage schedules"
ON public.maintenance_schedules FOR ALL
USING (is_technician_or_admin())
WITH CHECK (is_technician_or_admin());

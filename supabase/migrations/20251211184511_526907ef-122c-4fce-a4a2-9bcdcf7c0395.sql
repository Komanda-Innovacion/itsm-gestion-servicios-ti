-- Fix policies that incorrectly access auth.users table

-- Remove problematic policy from profiles that accesses auth.users directly
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;

-- Remove problematic policy from toner_tracking that accesses auth.users directly  
DROP POLICY IF EXISTS "Only admins can modify toner tracking" ON public.toner_tracking;
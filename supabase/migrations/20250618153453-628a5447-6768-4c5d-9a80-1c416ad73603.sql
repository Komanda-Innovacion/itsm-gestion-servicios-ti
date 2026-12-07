
-- First, let's drop any existing policies that might conflict
DROP POLICY IF EXISTS "Only admins can view login history" ON public.login_history;
DROP POLICY IF EXISTS "Authenticated users can view profiles based on role" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "System can insert profiles on user creation" ON public.profiles;

-- Enable RLS on login_history if not already enabled
ALTER TABLE public.login_history ENABLE ROW LEVEL SECURITY;

-- 1. Fix profiles table RLS policies
CREATE POLICY "Authenticated users can view profiles based on role" 
  ON public.profiles 
  FOR SELECT 
  USING (
    auth.uid() IS NOT NULL AND (
      -- Users can view their own profile
      auth.uid() = id OR
      -- Admins can view all profiles
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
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

-- 2. Add RLS policies for login_history table
CREATE POLICY "Only admins can view login history" 
  ON public.login_history 
  FOR SELECT 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 3. Add RLS policies for suppliers table
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view suppliers" 
  ON public.suppliers 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify suppliers" 
  ON public.suppliers 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 4. Add RLS policies for equipment_types table
ALTER TABLE public.equipment_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view equipment types" 
  ON public.equipment_types 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify equipment types" 
  ON public.equipment_types 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 5. Add RLS policies for locations table
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view locations" 
  ON public.locations 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify locations" 
  ON public.locations 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 6. Add RLS policies for business_units table
ALTER TABLE public.business_units ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view business units" 
  ON public.business_units 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify business units" 
  ON public.business_units 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 7. Add RLS policies for purchases table
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view purchases" 
  ON public.purchases 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify purchases" 
  ON public.purchases 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 8. Add RLS policies for assets table
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view assets" 
  ON public.assets 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify assets" 
  ON public.assets 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 9. Add RLS policies for toner_tracking table
ALTER TABLE public.toner_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view toner tracking" 
  ON public.toner_tracking 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify toner tracking" 
  ON public.toner_tracking 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 10. Add RLS policies for invoice_files table
ALTER TABLE public.invoice_files ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view invoice files" 
  ON public.invoice_files 
  FOR SELECT 
  USING (auth.uid() IS NOT NULL);

CREATE POLICY "Only admins can modify invoice files" 
  ON public.invoice_files 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

-- 11. Create security_events table for better security monitoring (only if it doesn't exist)
CREATE TABLE IF NOT EXISTS public.security_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('failed_login', 'suspicious_activity', 'unauthorized_access', 'data_access', 'password_change', 'profile_update', 'admin_action')),
  ip_address TEXT,
  user_agent TEXT,
  details JSONB,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Add RLS for security_events table
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Only admins can view security events" ON public.security_events;
DROP POLICY IF EXISTS "System can insert security events" ON public.security_events;

CREATE POLICY "Only admins can view security events" 
  ON public.security_events 
  FOR SELECT 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
  );

CREATE POLICY "System can insert security events" 
  ON public.security_events 
  FOR INSERT 
  WITH CHECK (true);

-- Create indexes for better performance (only if they don't exist)
CREATE INDEX IF NOT EXISTS idx_security_events_user_id ON public.security_events(user_id);
CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON public.security_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_severity ON public.security_events(severity);

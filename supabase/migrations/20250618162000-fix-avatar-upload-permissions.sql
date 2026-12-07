
-- Fix RLS policies for avatar uploads
-- Drop existing problematic policies
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;

-- Create simpler, more permissive policies for profiles
CREATE POLICY "Enable read access for authenticated users on their own profile" 
  ON public.profiles 
  FOR SELECT 
  USING (auth.uid() = id);

CREATE POLICY "Enable update access for authenticated users on their own profile" 
  ON public.profiles 
  FOR UPDATE 
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Enable insert access for authenticated users on their own profile" 
  ON public.profiles 
  FOR INSERT 
  WITH CHECK (auth.uid() = id);

-- Admin policy using direct email check to avoid recursion
CREATE POLICY "Enable admin access to all profiles" 
  ON public.profiles 
  FOR ALL 
  USING (
    auth.uid() IS NOT NULL AND
    EXISTS (
      SELECT 1 FROM auth.users 
      WHERE id = auth.uid() 
      AND email = 'eavalos@towerpizza.net'
    )
  );

-- Ensure storage policies are correct for avatars bucket
CREATE POLICY "Users can upload their own avatar files" 
  ON storage.objects 
  FOR INSERT 
  WITH CHECK (
    bucket_id = 'avatars' AND 
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can update their own avatar files" 
  ON storage.objects 
  FOR UPDATE 
  USING (
    bucket_id = 'avatars' AND 
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Users can delete their own avatar files" 
  ON storage.objects 
  FOR DELETE 
  USING (
    bucket_id = 'avatars' AND 
    (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Anyone can view avatar files" 
  ON storage.objects 
  FOR SELECT 
  USING (bucket_id = 'avatars');

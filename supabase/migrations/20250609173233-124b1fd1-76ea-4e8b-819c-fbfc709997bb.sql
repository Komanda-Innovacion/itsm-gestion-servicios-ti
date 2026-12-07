
-- First, update any existing profiles with invalid or null roles to 'read_only'
UPDATE public.profiles 
SET role = 'read_only' 
WHERE role IS NULL OR role NOT IN ('admin', 'read_only');

-- Now we can safely add the constraint
ALTER TABLE public.profiles 
  ALTER COLUMN role SET DEFAULT 'read_only',
  ADD CONSTRAINT valid_role CHECK (role IN ('admin', 'read_only'));

-- Also ensure the trigger function uses the correct role values
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Only insert if profile doesn't already exist
  INSERT INTO public.profiles (id, username, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    CASE 
      WHEN NEW.raw_user_meta_data->>'role' = 'admin' THEN 'admin'
      ELSE 'read_only'
    END
  )
  ON CONFLICT (id) DO NOTHING;
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log the error but don't fail the user creation
    RAISE WARNING 'Failed to create profile for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

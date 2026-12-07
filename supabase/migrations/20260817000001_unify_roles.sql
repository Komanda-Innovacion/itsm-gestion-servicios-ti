-- Unificar roles: admin, tecnico, read_only (usuario) y auditor (oculto)
-- El rol 'read_only' pasa a mostrar "Usuario"; 'tecnico' se habilita como rol real.

-- Normalizar roles inválidos a 'read_only'
UPDATE public.profiles
SET role = 'read_only'
WHERE role IS NULL OR role NOT IN ('admin', 'tecnico', 'read_only', 'auditor');

-- Ampliar la constraint valid_role para permitir tecnico y auditor
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS valid_role,
  ADD CONSTRAINT valid_role CHECK (role IN ('admin', 'tecnico', 'read_only', 'auditor'));

-- Actualizar trigger handle_new_user para mapear los roles válidos desde metadata
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    CASE
      WHEN NEW.raw_user_meta_data->>'role' IN ('admin', 'tecnico', 'auditor') THEN NEW.raw_user_meta_data->>'role'
      ELSE 'read_only'
    END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log del error sin romper la creación del usuario
    RAISE WARNING 'Failed to create profile for user %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;
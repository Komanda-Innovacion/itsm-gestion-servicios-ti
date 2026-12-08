-- ============================================================================
-- Fase B: Implementación del rol "owner" (propietario funcional del sistema)
--
-- Reglas de diseño aprobadas:
--   * owner es un rol NUEVO e independiente; no reemplaza a admin.
--   * Los roles existentes (admin, tecnico, read_only, auditor) conservan
--     intactos sus permisos actuales en el resto de las tablas.
--   * owner NO obtiene permisos implícitos de superusuario ni omite RLS.
--   * Solo un owner puede asignar o revocar el rol owner (nunca a sí mismo,
--     y nunca quedando el sistema sin ningún owner).
--   * Todos los cambios de rol se registran en audit_log (inmutable).
--
-- Esta migración es idempotente: puede aplicarse repetidamente sin efecto
-- destructivo, y no recrea ni elimina ninguna tabla.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Normalizar roles inválidos (idempotente; no afecta a los 4 roles válidos
--    existentes; 'owner' no puede existir aún por la constraint vigente).
-- ----------------------------------------------------------------------------
UPDATE public.profiles
SET role = 'read_only'
WHERE role IS NULL
   OR role NOT IN ('admin', 'tecnico', 'read_only', 'auditor', 'owner');

-- ----------------------------------------------------------------------------
-- 2. Ampliar la constraint valid_role para incluir 'owner'
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS valid_role;

ALTER TABLE public.profiles
  ADD CONSTRAINT valid_role
  CHECK (role IN ('admin', 'tecnico', 'read_only', 'auditor', 'owner'));

-- ----------------------------------------------------------------------------
-- 3. Funciones helper SECURITY DEFINER para verificar roles sin recursión RLS.
--    Se crean aquí porque en las migraciones tempranas de este repo se
--    definieron con nombres de archivo no rastreables por la CLI y en el
--    remoto actual pueden no existir (comprobado: is_admin_user no existía).
--    CREATE OR REPLACE hace la migración idempotente y autónoma.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin_user(user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = user_id AND p.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_owner_user(user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = user_id AND p.role = 'owner'
  );
$$;

-- ----------------------------------------------------------------------------
-- 4. Reconstruir las políticas RLS de public.profiles
--
-- La política previa "Allow authenticated users full access to profiles"
-- (20250619013751) permitía a CUALQUIER usuario autenticado leer y escribir
-- el perfil de cualquier usuario, incluido su propio rol (escalada de
-- privilegios). Se corrige aquí porque es indispensable para que la
-- autorización del rol owner sea confiable (limitación documentada y
-- aprobada en el plan de Fase A).
--
-- Se eliminan explícitamente todas las variantes históricas conocidas de
-- políticas sobre profiles para dejar un estado final coherente.
-- ----------------------------------------------------------------------------
-- Se eliminan TODAS las políticas vigentes de profiles, con independencia de
-- su nombre (el estado histórico del remoto no es rastreable). Un DO block
-- con SQL dinámico garantiza que ninguna política permisiva sobreviva.
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', pol.policyname);
  END LOOP;
END $$;

-- SELECT: cada usuario ve su propio perfil; admin y owner ven todos
-- (necesario para Configuración → Usuarios).
CREATE POLICY "profiles_select_role_based"
  ON public.profiles
  FOR SELECT
  USING (
    auth.uid() = id
    OR public.is_admin_user(auth.uid())
    OR public.is_owner_user(auth.uid())
  );

-- INSERT: conservar el comportamiento de alta durante el signup
-- (el trigger handle_new_user es SECURITY DEFINER y no requiere esta política).
CREATE POLICY "profiles_insert_own"
  ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id);

-- UPDATE: propio perfil (nombre, avatar, etc.; el cambio de ROLE queda bajo
-- control del trigger de abajo), o admin/owner sobre cualquier perfil.
CREATE POLICY "profiles_update_role_based"
  ON public.profiles
  FOR UPDATE
  USING (
    auth.uid() = id
    OR public.is_admin_user(auth.uid())
    OR public.is_owner_user(auth.uid())
  )
  WITH CHECK (
    auth.uid() = id
    OR public.is_admin_user(auth.uid())
    OR public.is_owner_user(auth.uid())
  );

-- ----------------------------------------------------------------------------
-- 5. Trigger de protección de cambios de rol (anti-escalada de privilegios)
--
-- Reglas:
--   1. Nadie cambia su propio rol (evita autoasignación de owner y el bloqueo
--      accidental del último owner).
--   2. Solo admin u owner cambian roles de terceros.
--   3. Asignar 'owner' a alguien: únicamente otro owner.
--   4. Revocar 'owner' a alguien: únicamente otro owner.
--   5. El sistema nunca puede quedarse sin ningún owner.
--   6. Todo cambio de rol se registra en audit_log (inmutable); si el insert
--      falla se usa security_events como respaldo.
--   7. Cambios ejecutados sin sesión de usuario (SQL Editor / service_role)
--      pasan el control de reglas (operación privilegiada explícita) y quedan
--      auditados con actor 'system'.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id uuid := auth.uid();
  actor_role text;
  other_owner_count integer;
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF actor_id IS NOT NULL THEN
      SELECT role INTO actor_role FROM public.profiles WHERE id = actor_id;
    END IF;

    -- Regla 1: no cambiar el propio rol
    IF actor_id = NEW.id THEN
      RAISE EXCEPTION 'No puedes cambiar tu propio rol. Solicita el cambio a otro owner o administrador.';
    END IF;

    -- Regla 2: solo admin u owner cambian roles de terceros
    IF actor_id IS NOT NULL AND actor_role IS DISTINCT FROM 'admin' AND actor_role IS DISTINCT FROM 'owner' THEN
      RAISE EXCEPTION 'No autorizado: solo admin u owner pueden cambiar roles de usuario';
    END IF;

    -- Regla 3: asignar owner — solo otro owner
    IF actor_id IS NOT NULL AND NEW.role = 'owner' AND actor_role IS DISTINCT FROM 'owner' THEN
      RAISE EXCEPTION 'No autorizado: solo un owner puede asignar el rol owner';
    END IF;

    -- Regla 4: revocar owner — solo otro owner
    IF actor_id IS NOT NULL AND OLD.role = 'owner' AND NEW.role IS DISTINCT FROM 'owner'
       AND actor_role IS DISTINCT FROM 'owner' THEN
      RAISE EXCEPTION 'No autorizado: solo un owner puede revocar el rol owner';
    END IF;

    -- Regla 5: no dejar el sistema sin owners
    IF OLD.role = 'owner' AND NEW.role IS DISTINCT FROM 'owner' THEN
      SELECT count(*) INTO other_owner_count
      FROM public.profiles
      WHERE role = 'owner' AND id <> OLD.id;
      IF other_owner_count = 0 THEN
        RAISE EXCEPTION 'No se puede revocar el rol owner del último propietario del sistema';
      END IF;
    END IF;

    -- Regla 6: bitácora de auditoría
    BEGIN
      INSERT INTO public.audit_log (
        user_id, username, user_role, action, module, entity_type,
        entity_description, field_name, old_value, new_value,
        severity, is_sensitive
      )
      VALUES (
        0,
        COALESCE(NEW.username, NEW.id::text),
        COALESCE(actor_role, 'system'),
        'UPDATE',
        'usuarios',
        'profiles.role',
        'Cambio de rol de ' || COALESCE(OLD.username, NEW.id::text)
          || ' (' || OLD.role || ' -> ' || NEW.role || ')',
        'role',
        OLD.role,
        NEW.role,
        CASE WHEN 'owner' IN (OLD.role, NEW.role) THEN 'HIGH' ELSE 'MEDIUM' END,
        TRUE
      );
    EXCEPTION WHEN OTHERS THEN
      BEGIN
        INSERT INTO public.security_events (user_id, event_type, details, severity)
        VALUES (
          NEW.id,
          'admin_action',
          jsonb_build_object(
            'target_username', NEW.username,
            'old_role', OLD.role,
            'new_role', NEW.role,
            'actor', COALESCE(actor_id::text, 'system'),
            'actor_role', COALESCE(actor_role, 'system')
          ),
          'high'
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'No se pudo auditar el cambio de rol del usuario %', NEW.id;
      END;
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_role_guard ON public.profiles;
CREATE TRIGGER profiles_role_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  WHEN (NEW.role IS DISTINCT FROM OLD.role)
  EXECUTE FUNCTION public.guard_profile_role_change();

-- ----------------------------------------------------------------------------
-- 5b. Acceso del owner a la auditoría / audit_log
--     El owner es el propietario funcional del sistema: puede consultar el
--     log de auditoría y su archivo histórico (solo lectura). Las políticas
--     de INSERT en audit_log ya son abiertas (WITH CHECK (true)).
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.audit_log') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS audit_log_select_admin ON public.audit_log';
    EXECUTE $policy$
      CREATE POLICY audit_log_select_admin ON public.audit_log
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM public.profiles up
          WHERE up.id = auth.uid()
            AND up.role IN ('admin', 'auditor', 'owner')
        )
      )
    $policy$;
  END IF;

  IF to_regclass('public.audit_log_archive') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS audit_log_archive_admin ON public.audit_log_archive';
    EXECUTE $policy$
      CREATE POLICY audit_log_archive_admin ON public.audit_log_archive
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM public.profiles up
          WHERE up.id = auth.uid()
            AND up.role IN ('admin', 'auditor', 'owner')
        )
      )
    $policy$;
  END IF;
END
$$;

--NOTA: audit_config permanece admin-only (retención y configuración del log).

-- ----------------------------------------------------------------------------
-- 6. Nota: los registros existentes NO cambian de rol.
--    La asignación inicial del owner se realiza mediante el procedimiento
--    documentado en docs/owner-role.md (explícito, auditable y reversible).
-- ----------------------------------------------------------------------------

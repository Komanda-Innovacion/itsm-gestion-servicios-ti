-- ============================================================================
-- Parche del trigger profiles_role_guard: rutas privilegiadas sin sesión
--
-- En la aplicación de la asignación del owner inicial se detectó que el guard
-- rechazaba cambios ejecutados sin sesión de usuario (SQL Editor, service_role,
-- migraciones), contrariando el diseño documentado (autora 'system').
--
-- Ajuste de seguridad: auth.uid() IS NULL solo es alcanzable en rutas
-- privilegiadas explícitas: PostgREST siempre resuelve auth.uid() desde el JWT
-- y la RLS de profiles prohíbe a anon/authenticated actualizar filas ajenas;
-- cualquier UPDATE con actor NULL proviene de superusuario/service_role.
-- Estos cambios siguen quedando auditados con actor 'system'.
-- ============================================================================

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

      -- Regla 1: nadie cambia su propio rol
      IF actor_id = NEW.id THEN
        RAISE EXCEPTION 'No puedes cambiar tu propio rol. Solicita el cambio a otro owner o administrador.';
      END IF;

      -- Regla 2: solo admin u owner cambian roles de terceros
      IF actor_role IS DISTINCT FROM 'admin' AND actor_role IS DISTINCT FROM 'owner' THEN
        RAISE EXCEPTION 'No autorizado: solo admin u owner pueden cambiar roles de usuario';
      END IF;

      -- Regla 3: asignar owner — solo otro owner
      IF NEW.role = 'owner' AND actor_role IS DISTINCT FROM 'owner' THEN
        RAISE EXCEPTION 'No autorizado: solo un owner puede asignar el rol owner';
      END IF;

      -- Regla 4: revocar owner — solo otro owner
      IF OLD.role = 'owner' AND NEW.role IS DISTINCT FROM 'owner'
         AND actor_role IS DISTINCT FROM 'owner' THEN
        RAISE EXCEPTION 'No autorizado: solo un owner puede revocar el rol owner';
      END IF;
    END IF;

    -- Rutas privilegiadas (actor NULL) están exentas de las reglas 1-4.

    -- Regla 5: el sistema nunca queda sin owners (aplica a todas las rutas)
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

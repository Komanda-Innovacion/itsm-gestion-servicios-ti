-- ============================================================================
-- Asignación del OWNER INICIAL de acuerdo al procedimiento §4 de
-- docs/owner-role.md, autorizado por el propietario del proyecto.
--
-- Usuario inicial designado: admin@ejemplo.com (rol admin vigente).
--
-- * Idempotente: si el usuario ya es owner, es un no-op.
-- * Auditable: el UPDATE pasa por el trigger profiles_role_guard, que registra
--   el cambio en audit_log con actor 'system'.
-- * Reversible: UPDATE ... SET role='admin' WHERE username='<email>'
--   (requiere que exista otro owner, según el guard).
-- ============================================================================

DO $$
DECLARE
  modificados int;
BEGIN
  UPDATE public.profiles
  SET role = 'owner'
  WHERE username = 'admin@ejemplo.com'
    AND role = 'admin';

  GET DIAGNOSTICS modificados = ROW_COUNT;

  IF modificados = 1 THEN
    RAISE NOTICE 'Owner inicial asignado: admin@ejemplo.com';
  ELSE
    IF EXISTS (
      SELECT 1 FROM public.profiles
      WHERE username = 'admin@ejemplo.com' AND role = 'owner'
    ) THEN
      RAISE NOTICE 'admin@ejemplo.com ya es owner; sin cambios.';
    ELSE
      RAISE EXCEPTION
        'No se encontró al owner inicial designado (admin@ejemplo.com con rol admin). Verificar el username real en public.profiles.';
    END IF;
  END IF;
END $$;

-- Fix RLS for acuerdo_historial trigger
-- The trigger function trg_acuerdo_historial() runs as SECURITY INVOKER by default,
-- but acuerdo_historial has RLS enabled with only a SELECT policy (no INSERT policy).
-- This causes "new row violates row-level security policy" errors when the trigger fires.
--
-- Fix: Recreate the trigger function with SECURITY DEFINER so the audit trail
-- is always written regardless of user permissions on acuerdo_historial.

CREATE OR REPLACE FUNCTION trg_acuerdo_historial()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_nuevo)
    VALUES (NEW.id, NEW.created_by, 'creado', 'Acuerdo creado', NEW.estado);
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.estado IS DISTINCT FROM NEW.estado THEN
      INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_anterior, valor_nuevo)
      VALUES (NEW.id, NEW.updated_by, 'cambio_estado', 'Cambio de estado', OLD.estado, NEW.estado);
    END IF;
    IF OLD.responsable_principal IS DISTINCT FROM NEW.responsable_principal THEN
      INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_anterior, valor_nuevo)
      VALUES (NEW.id, NEW.updated_by, 'cambio_responsable', 'Cambio de responsable', OLD.responsable_principal::TEXT, NEW.responsable_principal::TEXT);
    END IF;
    IF OLD.porcentaje_avance IS DISTINCT FROM NEW.porcentaje_avance THEN
      INSERT INTO acuerdo_historial (acuerdo_id, user_id, accion, descripcion, valor_anterior, valor_nuevo)
      VALUES (NEW.id, NEW.updated_by, 'actualizacion_avance', 'Actualización de avance', OLD.porcentaje_avance::TEXT, NEW.porcentaje_avance::TEXT);
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

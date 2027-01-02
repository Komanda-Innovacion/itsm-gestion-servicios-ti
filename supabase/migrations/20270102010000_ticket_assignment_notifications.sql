-- ============================================================================
-- Notificación multicanal al asignar o reasignar un ticket
--
-- Flujo:
--   tickets (INSERT con assigned_to / UPDATE que cambia assigned_to)
--     -> trigger public.notify_ticket_assignment()
--     -> Edge Function notify-ticket-assignment (no bloqueante vía pg_net)
--        -> Notificación in-app (ticket_notifications)
--        -> Correo al agente asignado (Resend, layout base de Komanda)
--        -> Slack (webhook existente)
--
-- Reglas:
--   - No notifica si assigned_to es NULL.
--   - No notifica si el actor que asigna es el mismo agente asignado.
--   - No bloquea la transacción que guarda el ticket: pg_net encola la
--     petición HTTP y los errores se reportan solo como WARNING.
-- ============================================================================

-- La campana de la Topbar muestra título + mensaje. La tabla histórica solo
-- tenía `message`; se agrega `title` sin romper los registros existentes.
ALTER TABLE public.ticket_notifications
  ADD COLUMN IF NOT EXISTS title TEXT;

-- service_role necesita permisos explícitos en esta base (omite RLS, pero no
-- los GRANT de SQL).
GRANT SELECT, INSERT ON public.ticket_notifications TO service_role;
GRANT SELECT ON public.tickets TO service_role;
GRANT SELECT ON public.profiles TO service_role;
GRANT SELECT ON public.branches TO service_role;
GRANT SELECT ON public.business_units TO service_role;
GRANT SELECT ON public.contacts TO service_role;
GRANT SELECT ON public.helpdesk_clients TO service_role;
GRANT SELECT ON public.subscription_settings TO service_role;

CREATE OR REPLACE FUNCTION public.notify_ticket_assignment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_actor_id UUID;
  v_base_url TEXT;
  v_service_key TEXT;
  v_payload JSONB;
BEGIN
  -- Solo interesan asignaciones vigentes (nuevo responsable no nulo).
  IF NEW.assigned_to IS NULL THEN
    RETURN NEW;
  END IF;

  -- En UPDATE solo se dispara si el responsable realmente cambió.
  IF TG_OP = 'UPDATE' AND NEW.assigned_to IS NOT DISTINCT FROM OLD.assigned_to THEN
    RETURN NEW;
  END IF;

  -- En INSERT solo se dispara cuando el alta ya nace asignada a alguien.
  IF TG_OP NOT IN ('INSERT', 'UPDATE') THEN
    RETURN NEW;
  END IF;

  -- Actor que realizó la asignación. En llamadas desde la app es el usuario
  -- autenticado; en procesos internos (service_role) queda NULL y la Edge
  -- Function lo etiqueta como "Sistema".
  v_actor_id := auth.uid();

  -- Evita auto-notificaciones: si el agente se asigna el ticket a sí mismo,
  -- no tiene sentido avisarle por los tres canales.
  IF v_actor_id IS NOT NULL AND v_actor_id = NEW.assigned_to THEN
    RETURN NEW;
  END IF;

  -- URL base y service_role desde Vault (mismo patrón que los crons del
  -- proyecto). No se dejan hosts ni claves fijas en el repositorio.
  SELECT decrypted_secret INTO v_base_url
  FROM vault.decrypted_secrets
  WHERE name IN ('resumen_itsm_base_url', 'supabase_project_url')
  ORDER BY CASE name WHEN 'resumen_itsm_base_url' THEN 0 ELSE 1 END
  LIMIT 1;

  SELECT decrypted_secret INTO v_service_key
  FROM vault.decrypted_secrets
  WHERE name IN ('service_role_key', 'imap_service_role_key')
  ORDER BY CASE name WHEN 'service_role_key' THEN 0 ELSE 1 END
  LIMIT 1;

  IF v_base_url IS NULL OR v_service_key IS NULL THEN
    RAISE WARNING 'notify-ticket-assignment omitido para ticket %: faltan secretos en Vault (url/service_role)', NEW.id;
    RETURN NEW;
  END IF;

  v_payload := jsonb_build_object(
    'type', TG_OP,
    'table', 'tickets',
    'schema', 'public',
    'record', row_to_json(NEW)::jsonb,
    'old_record', CASE WHEN TG_OP = 'UPDATE' THEN row_to_json(OLD)::jsonb ELSE NULL END,
    'actorId', v_actor_id
  );

  PERFORM net.http_post(
    url := rtrim(v_base_url, '/') || '/functions/v1/notify-ticket-assignment',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_service_key,
      'apikey', v_service_key
    ),
    body := v_payload
  );

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Un fallo de notificación nunca debe impedir guardar la asignación.
    RAISE WARNING 'No se pudo encolar notify-ticket-assignment para ticket %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.notify_ticket_assignment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_ticket_assignment_notify_insert ON public.tickets;
DROP TRIGGER IF EXISTS trg_ticket_assignment_notify_update ON public.tickets;

-- Alta con agente asignado desde el inicio.
CREATE TRIGGER trg_ticket_assignment_notify_insert
  AFTER INSERT ON public.tickets
  FOR EACH ROW
  WHEN (NEW.assigned_to IS NOT NULL)
  EXECUTE FUNCTION public.notify_ticket_assignment();

-- Asignación o reasignación (X -> Y) en tickets existentes.
CREATE TRIGGER trg_ticket_assignment_notify_update
  AFTER UPDATE OF assigned_to ON public.tickets
  FOR EACH ROW
  WHEN (NEW.assigned_to IS NOT NULL AND OLD.assigned_to IS DISTINCT FROM NEW.assigned_to)
  EXECUTE FUNCTION public.notify_ticket_assignment();

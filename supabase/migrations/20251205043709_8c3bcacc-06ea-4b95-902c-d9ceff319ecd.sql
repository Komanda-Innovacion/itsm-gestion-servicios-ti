-- Primero eliminar datos relacionados (por las foreign keys)
DELETE FROM ticket_notifications;
DELETE FROM ticket_comments;
DELETE FROM ticket_attachments;

-- Eliminar todos los tickets
DELETE FROM tickets;

-- Actualizar la función para reiniciar el contador desde 1
CREATE OR REPLACE FUNCTION public.generate_ticket_number()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
DECLARE
  next_number INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_number FROM 5) AS INTEGER)), 0) + 1
  INTO next_number
  FROM tickets;
  
  NEW.ticket_number := 'TCK-' || LPAD(next_number::TEXT, 6, '0');
  RETURN NEW;
END;
$function$;
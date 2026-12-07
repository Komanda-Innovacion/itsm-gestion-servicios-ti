-- Fix: generate_ticket_number() era ejecutada bajo el rol authenticated y su
-- SELECT interno estaba sujeto a RLS, por lo que técnicos solo veían sus propios
-- tickets y calculaban un MAX incorrecto -> colisión en tickets_ticket_number_key.
-- Se marca SECURITY DEFINER + SET search_path para que siempre calcule el MAX global.

CREATE OR REPLACE FUNCTION public.generate_ticket_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE
  next_number INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_number FROM 5) AS INTEGER)), 0) + 1
  INTO next_number
  FROM public.tickets;

  NEW.ticket_number := 'TCK-' || LPAD(next_number::TEXT, 6, '0');
  RETURN NEW;
END;
$function$;
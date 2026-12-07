-- Drop the old trigger and function
DROP TRIGGER IF EXISTS on_ticket_created_notify_slack ON public.tickets;
DROP FUNCTION IF EXISTS public.notify_ticket_slack_webhook();

-- Create a new function that calls the edge function using the project URL directly
CREATE OR REPLACE FUNCTION public.notify_ticket_slack_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  payload JSONB;
  edge_function_url TEXT;
BEGIN
  -- Construct the edge function URL using the Supabase project reference
  edge_function_url := 'https://oveqaxavcsskanbsrrzx.supabase.co/functions/v1/notify-ticket-slack';
  
  -- Build the payload
  payload := jsonb_build_object(
    'type', 'INSERT',
    'table', 'tickets',
    'record', row_to_json(NEW)::jsonb,
    'schema', 'public'
  );

  -- Call the edge function via pg_net
  PERFORM net.http_post(
    url := edge_function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'service_role_key' LIMIT 1)
    ),
    body := payload
  );

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'Failed to send Slack notification for ticket %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$function$;

-- Recreate the trigger
CREATE TRIGGER on_ticket_created_notify_slack
  AFTER INSERT ON public.tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_ticket_slack_webhook();

-- Create a database webhook trigger that calls the notify-ticket-slack edge function
-- when a new ticket is inserted
CREATE OR REPLACE FUNCTION public.notify_ticket_slack_webhook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  edge_function_url TEXT;
  service_role_key TEXT;
  payload JSONB;
BEGIN
  edge_function_url := current_setting('app.settings.supabase_url', true) || '/functions/v1/notify-ticket-slack';
  service_role_key := current_setting('app.settings.service_role_key', true);
  
  -- Build the payload matching Supabase webhook format
  payload := jsonb_build_object(
    'type', 'INSERT',
    'table', 'tickets',
    'record', row_to_json(NEW)::jsonb,
    'schema', 'public'
  );

  -- Call the edge function via net extension
  PERFORM net.http_post(
    url := edge_function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_role_key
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

-- Create the trigger
CREATE TRIGGER on_ticket_created_notify_slack
  AFTER INSERT ON public.tickets
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_ticket_slack_webhook();

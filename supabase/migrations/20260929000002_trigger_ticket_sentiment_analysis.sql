-- Trigger que solicita el análisis de sentimiento del ticket recién creado
CREATE OR REPLACE FUNCTION public.request_ticket_sentiment()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  PERFORM supabase_functions.invoke(
    'analyze-ticket-sentiment',
    json_build_object('ticket_id', NEW.id, 'source_type', 'initial_description')
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ticket_sentiment ON public.tickets;
CREATE TRIGGER trg_ticket_sentiment
AFTER INSERT ON public.tickets
FOR EACH ROW EXECUTE FUNCTION public.request_ticket_sentiment();

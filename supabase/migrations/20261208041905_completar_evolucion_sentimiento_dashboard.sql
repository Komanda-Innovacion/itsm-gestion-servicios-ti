-- Permite que el análisis de la descripción inicial no dependa de un comentario.
ALTER TABLE public.ticket_sentiment_analysis
  ALTER COLUMN source_id DROP NOT NULL;

DROP INDEX IF EXISTS public.uq_ticket_sentiment_ticket_source;
CREATE UNIQUE INDEX IF NOT EXISTS uq_ticket_sentiment_ticket_source
  ON public.ticket_sentiment_analysis (ticket_id, source_type, source_id)
  ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ticket_sentiment_initial_description
  ON public.ticket_sentiment_analysis (ticket_id, source_type)
  WHERE source_type = 'initial_description' AND source_id IS NULL;

-- Analiza cada comentario nuevo y conserva la evolución cronológica del ticket.
CREATE OR REPLACE FUNCTION public.request_comment_sentiment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  PERFORM supabase_functions.invoke(
    'analyze-ticket-sentiment',
    json_build_object(
      'ticket_id', NEW.ticket_id,
      'source_type', 'comment',
      'source_id', NEW.id
    )
  );
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.ticket_comments') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_ticket_comment_sentiment ON public.ticket_comments;
    CREATE TRIGGER trg_ticket_comment_sentiment
    AFTER INSERT ON public.ticket_comments
    FOR EACH ROW
    EXECUTE FUNCTION public.request_comment_sentiment();
  END IF;
END;
$$;

GRANT SELECT ON TABLE public.ticket_sentiment_analysis TO authenticated;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'sentiment_category') THEN
        CREATE TYPE public.sentiment_category AS ENUM ('positive','neutral','negative','indeterminate');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'emotion_category') THEN
        CREATE TYPE public.emotion_category AS ENUM ('frustration','anger','concern','dissatisfaction','urgency','calm','satisfaction','confusion','indeterminate');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'intensity_category') THEN
        CREATE TYPE public.intensity_category AS ENUM ('low','medium','high','indeterminate');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'impact_category') THEN
        CREATE TYPE public.impact_category AS ENUM ('low','medium','high','critical','indeterminate');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'dissatisfaction_risk') THEN
        CREATE TYPE public.dissatisfaction_risk AS ENUM ('low','medium','high');
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'status_category') THEN
        CREATE TYPE public.status_category AS ENUM ('pending','processing','completed','failed');
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.ticket_sentiment_analysis (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
    source_type text NOT NULL CHECK (source_type IN ('initial_description','comment')),
    source_id UUID NOT NULL,
    sentiment sentiment_category NOT NULL,
    emotion emotion_category NOT NULL,
    intensity intensity_category NOT NULL,
    perceived_impact impact_category NOT NULL,
    dissatisfaction_risk dissatisfaction_risk NOT NULL,
    confidence numeric(3,2) NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    summary text NOT NULL,
    recommended_action text NOT NULL,
    model text NOT NULL,
    prompt_version text NOT NULL,
    status status_category NOT NULL DEFAULT 'pending',
    error_message text,
    analyzed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ticket_sentiment_ticket_id ON public.ticket_sentiment_analysis(ticket_id);
CREATE INDEX IF NOT EXISTS idx_ticket_sentiment_status ON public.ticket_sentiment_analysis(status);
CREATE INDEX IF NOT EXISTS idx_ticket_sentiment_source ON public.ticket_sentiment_analysis(source_type, source_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ticket_sentiment_ticket_source ON public.ticket_sentiment_analysis(ticket_id, source_type, source_id);

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ticket_sentiment_updated_at ON public.ticket_sentiment_analysis;
CREATE TRIGGER trg_ticket_sentiment_updated_at BEFORE UPDATE ON public.ticket_sentiment_analysis
FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Policies
DROP POLICY IF EXISTS ts_select ON public.ticket_sentiment_analysis;
CREATE POLICY ts_select ON public.ticket_sentiment_analysis
FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS ts_insert ON public.ticket_sentiment_analysis;
CREATE POLICY ts_insert ON public.ticket_sentiment_analysis
FOR INSERT TO authenticated
WITH CHECK (public.is_technician_or_admin());

DROP POLICY IF EXISTS ts_update ON public.ticket_sentiment_analysis;
CREATE POLICY ts_update ON public.ticket_sentiment_analysis
FOR UPDATE TO authenticated
USING (public.is_technician_or_admin())
WITH CHECK (public.is_technician_or_admin());

DROP POLICY IF EXISTS ts_delete ON public.ticket_sentiment_analysis;
CREATE POLICY ts_delete ON public.ticket_sentiment_analysis
FOR DELETE TO authenticated USING (public.is_admin());
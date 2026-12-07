-- Create newsletter status enum
CREATE TYPE newsletter_status AS ENUM ('draft', 'scheduled', 'sending', 'sent');

-- Create newsletter recipient status enum
CREATE TYPE newsletter_recipient_status AS ENUM ('pending', 'sent', 'failed', 'bounced');

-- Create newsletters table
CREATE TABLE public.newsletters (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title VARCHAR NOT NULL,
  subject VARCHAR NOT NULL,
  content TEXT NOT NULL,
  category_id UUID REFERENCES public.ticket_categories(id) ON DELETE SET NULL,
  author_id UUID NOT NULL,
  status newsletter_status NOT NULL DEFAULT 'draft',
  scheduled_at TIMESTAMP WITH TIME ZONE,
  sent_at TIMESTAMP WITH TIME ZONE,
  recipients_count INTEGER DEFAULT 0,
  open_count INTEGER DEFAULT 0,
  click_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create newsletter recipients table
CREATE TABLE public.newsletter_recipients (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  newsletter_id UUID NOT NULL REFERENCES public.newsletters(id) ON DELETE CASCADE,
  client_id UUID REFERENCES public.helpdesk_clients(id) ON DELETE SET NULL,
  email VARCHAR NOT NULL,
  full_name VARCHAR,
  status newsletter_recipient_status NOT NULL DEFAULT 'pending',
  tracking_id UUID NOT NULL DEFAULT gen_random_uuid(),
  sent_at TIMESTAMP WITH TIME ZONE,
  opened_at TIMESTAMP WITH TIME ZONE,
  open_count INTEGER DEFAULT 0,
  clicked_at TIMESTAMP WITH TIME ZONE,
  click_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Create newsletter feedback table
CREATE TABLE public.newsletter_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  newsletter_id UUID NOT NULL REFERENCES public.newsletters(id) ON DELETE CASCADE,
  recipient_id UUID REFERENCES public.newsletter_recipients(id) ON DELETE SET NULL,
  tracking_id UUID NOT NULL,
  rating INTEGER CHECK (rating >= 1 AND rating <= 5),
  feedback TEXT,
  ticket_avoided BOOLEAN DEFAULT false,
  was_helpful BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.newsletters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_feedback ENABLE ROW LEVEL SECURITY;

-- RLS Policies for newsletters
CREATE POLICY "Admins can manage newsletters"
  ON public.newsletters FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view sent newsletters"
  ON public.newsletters FOR SELECT
  USING (auth.uid() IS NOT NULL AND status = 'sent');

-- RLS Policies for newsletter_recipients
CREATE POLICY "Admins can manage newsletter recipients"
  ON public.newsletter_recipients FOR ALL
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "System can update recipient status"
  ON public.newsletter_recipients FOR UPDATE
  USING (true);

-- RLS Policies for newsletter_feedback
CREATE POLICY "Anyone can submit newsletter feedback"
  ON public.newsletter_feedback FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Admins can view newsletter feedback"
  ON public.newsletter_feedback FOR SELECT
  USING (is_admin());

-- Create indexes for performance
CREATE INDEX idx_newsletters_status ON public.newsletters(status);
CREATE INDEX idx_newsletters_category ON public.newsletters(category_id);
CREATE INDEX idx_newsletter_recipients_newsletter ON public.newsletter_recipients(newsletter_id);
CREATE INDEX idx_newsletter_recipients_tracking ON public.newsletter_recipients(tracking_id);
CREATE INDEX idx_newsletter_feedback_newsletter ON public.newsletter_feedback(newsletter_id);
CREATE INDEX idx_newsletter_feedback_tracking ON public.newsletter_feedback(tracking_id);

-- Trigger for updated_at
CREATE TRIGGER update_newsletters_updated_at
  BEFORE UPDATE ON public.newsletters
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
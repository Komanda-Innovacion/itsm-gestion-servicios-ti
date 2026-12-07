-- Create table for satisfaction surveys
CREATE TABLE public.ticket_satisfaction_surveys (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  feedback TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(ticket_id) -- One survey per ticket
);

-- Enable RLS
ALTER TABLE public.ticket_satisfaction_surveys ENABLE ROW LEVEL SECURITY;

-- Allow public insert (for survey submission without auth)
CREATE POLICY "Anyone can submit a survey" 
ON public.ticket_satisfaction_surveys 
FOR INSERT 
WITH CHECK (true);

-- Allow authenticated users to view surveys
CREATE POLICY "Authenticated users can view surveys" 
ON public.ticket_satisfaction_surveys 
FOR SELECT 
USING (auth.uid() IS NOT NULL);

-- Create index for faster lookups
CREATE INDEX idx_satisfaction_surveys_ticket_id ON public.ticket_satisfaction_surveys(ticket_id);
CREATE INDEX idx_satisfaction_surveys_created_at ON public.ticket_satisfaction_surveys(created_at);
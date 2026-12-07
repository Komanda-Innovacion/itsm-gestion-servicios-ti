-- Create table for ticket tasks
CREATE TABLE public.ticket_tasks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ticket_id UUID NOT NULL REFERENCES public.tickets(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  completed BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  completed_at TIMESTAMP WITH TIME ZONE,
  position INTEGER NOT NULL DEFAULT 0
);

-- Enable RLS
ALTER TABLE public.ticket_tasks ENABLE ROW LEVEL SECURITY;

-- Policies for authenticated users (internal use only)
CREATE POLICY "Authenticated users can view ticket tasks"
ON public.ticket_tasks
FOR SELECT
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can insert ticket tasks"
ON public.ticket_tasks
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update ticket tasks"
ON public.ticket_tasks
FOR UPDATE
USING (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete ticket tasks"
ON public.ticket_tasks
FOR DELETE
USING (auth.uid() IS NOT NULL);

-- Index for faster queries
CREATE INDEX idx_ticket_tasks_ticket_id ON public.ticket_tasks(ticket_id);
CREATE INDEX idx_ticket_tasks_position ON public.ticket_tasks(ticket_id, position);
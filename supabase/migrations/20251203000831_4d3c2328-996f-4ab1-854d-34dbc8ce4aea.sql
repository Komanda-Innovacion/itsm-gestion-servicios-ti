-- Add merged_into field to tickets table for tracking merged tickets
ALTER TABLE public.tickets 
ADD COLUMN merged_into uuid REFERENCES public.tickets(id),
ADD COLUMN merged_at timestamp with time zone;

-- Add comment to indicate the purpose
COMMENT ON COLUMN public.tickets.merged_into IS 'Reference to the ticket this was merged into';
COMMENT ON COLUMN public.tickets.merged_at IS 'Timestamp when this ticket was merged';
-- Add column to store HTML version of email content for tickets created via email
ALTER TABLE public.tickets 
ADD COLUMN description_html TEXT;

-- Add a comment for documentation
COMMENT ON COLUMN public.tickets.description_html IS 'HTML version of description, used for emails with embedded images/signatures';
-- Add category_id column to helpdesk_news table
ALTER TABLE public.helpdesk_news 
ADD COLUMN category_id uuid REFERENCES public.ticket_categories(id) ON DELETE SET NULL;

-- Create index for better query performance
CREATE INDEX idx_helpdesk_news_category_id ON public.helpdesk_news(category_id);
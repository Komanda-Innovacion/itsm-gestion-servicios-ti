-- Create table for predefined responses
CREATE TABLE public.predefined_responses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.predefined_responses ENABLE ROW LEVEL SECURITY;

-- Users can view their own responses
CREATE POLICY "Users can view their own predefined responses"
ON public.predefined_responses
FOR SELECT
USING (auth.uid() = user_id);

-- Users can create their own responses
CREATE POLICY "Users can create their own predefined responses"
ON public.predefined_responses
FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Users can update their own responses
CREATE POLICY "Users can update their own predefined responses"
ON public.predefined_responses
FOR UPDATE
USING (auth.uid() = user_id);

-- Users can delete their own responses
CREATE POLICY "Users can delete their own predefined responses"
ON public.predefined_responses
FOR DELETE
USING (auth.uid() = user_id);

-- Create trigger for updated_at
CREATE TRIGGER update_predefined_responses_updated_at
BEFORE UPDATE ON public.predefined_responses
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- Create storage bucket for ticket attachments
INSERT INTO storage.buckets (id, name, public)
VALUES ('ticket-attachments', 'ticket-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- Create policies for ticket attachments bucket
-- Allow authenticated users to upload files
CREATE POLICY "Authenticated users can upload ticket attachments"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'ticket-attachments' 
  AND auth.uid() IS NOT NULL
);

-- Allow authenticated users to view ticket attachments
CREATE POLICY "Authenticated users can view ticket attachments"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'ticket-attachments' 
  AND auth.uid() IS NOT NULL
);

-- Allow admins to delete ticket attachments
CREATE POLICY "Admins can delete ticket attachments"
ON storage.objects
FOR DELETE
USING (
  bucket_id = 'ticket-attachments' 
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);
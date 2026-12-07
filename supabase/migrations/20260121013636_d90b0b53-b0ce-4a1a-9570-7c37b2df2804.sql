-- Add policy to allow users to delete recipients from their own draft newsletters
CREATE POLICY "Users can delete recipients from their draft newsletters"
ON public.newsletter_recipients
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM newsletters 
    WHERE newsletters.id = newsletter_recipients.newsletter_id 
    AND newsletters.status = 'draft'
    AND newsletters.author_id = auth.uid()
  )
);

-- Add policy to allow users to insert recipients to their own draft newsletters
CREATE POLICY "Users can add recipients to their draft newsletters"
ON public.newsletter_recipients
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM newsletters 
    WHERE newsletters.id = newsletter_id 
    AND newsletters.status = 'draft'
    AND newsletters.author_id = auth.uid()
  )
);
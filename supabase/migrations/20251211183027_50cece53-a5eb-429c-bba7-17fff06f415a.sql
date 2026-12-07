-- Drop restrictive admin-only policy for inserts
DROP POLICY IF EXISTS "Admins can manage ticket attachments" ON public.ticket_attachments;

-- Create policy to allow all authenticated users to insert attachments
CREATE POLICY "Authenticated users can insert ticket attachments"
ON public.ticket_attachments
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

-- Create policy to allow admins to update and delete attachments
CREATE POLICY "Admins can update ticket attachments"
ON public.ticket_attachments
FOR UPDATE
TO authenticated
USING (is_admin());

CREATE POLICY "Admins can delete ticket attachments"
ON public.ticket_attachments
FOR DELETE
TO authenticated
USING (is_admin());
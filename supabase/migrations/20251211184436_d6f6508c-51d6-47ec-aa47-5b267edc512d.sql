-- Drop the restrictive admin-only policy for ticket_comments
DROP POLICY IF EXISTS "Admins can manage ticket comments" ON public.ticket_comments;

-- Create policy to allow all authenticated users to insert comments
CREATE POLICY "Authenticated users can insert ticket comments"
ON public.ticket_comments
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() IS NOT NULL);

-- Create policy to allow admins to update comments
CREATE POLICY "Admins can update ticket comments"
ON public.ticket_comments
FOR UPDATE
TO authenticated
USING (is_admin());

-- Create policy to allow admins to delete comments
CREATE POLICY "Admins can delete ticket comments"
ON public.ticket_comments
FOR DELETE
TO authenticated
USING (is_admin());
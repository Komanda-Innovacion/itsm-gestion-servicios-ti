-- Allow admins to delete ticket notifications
CREATE POLICY "Admins can delete ticket notifications" 
ON public.ticket_notifications 
FOR DELETE 
USING (is_admin());
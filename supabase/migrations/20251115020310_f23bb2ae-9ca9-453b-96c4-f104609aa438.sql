-- Enable realtime for tickets table
ALTER TABLE public.tickets REPLICA IDENTITY FULL;

-- Create a notifications table to store ticket notifications
CREATE TABLE IF NOT EXISTS public.ticket_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id),
  type TEXT NOT NULL, -- 'status_change', 'comment_added', 'assigned', 'created'
  message TEXT NOT NULL,
  read BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  metadata JSONB DEFAULT '{}'::jsonb
);

-- Enable RLS on ticket_notifications
ALTER TABLE public.ticket_notifications ENABLE ROW LEVEL SECURITY;

-- Users can view their own notifications
CREATE POLICY "Users can view their own notifications"
  ON public.ticket_notifications
  FOR SELECT
  USING (auth.uid() = user_id);

-- System can insert notifications
CREATE POLICY "System can insert notifications"
  ON public.ticket_notifications
  FOR INSERT
  WITH CHECK (true);

-- Users can update their own notifications (mark as read)
CREATE POLICY "Users can update their own notifications"
  ON public.ticket_notifications
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Create index for better performance
CREATE INDEX IF NOT EXISTS idx_ticket_notifications_user_id ON public.ticket_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_ticket_notifications_read ON public.ticket_notifications(read) WHERE read = false;

-- Enable realtime on ticket_notifications
ALTER TABLE public.ticket_notifications REPLICA IDENTITY FULL;
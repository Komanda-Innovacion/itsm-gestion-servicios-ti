-- Create enum for ticket status
CREATE TYPE ticket_status AS ENUM ('nuevo', 'abierto', 'pendiente', 'cerrado');

-- Create enum for ticket priority
CREATE TYPE ticket_priority AS ENUM ('baja', 'media', 'alta', 'critica');

-- Create ticket categories table
CREATE TABLE ticket_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  description TEXT,
  color VARCHAR(7) DEFAULT '#3B82F6',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create helpdesk clients table
CREATE TABLE helpdesk_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  business_unit_id UUID REFERENCES business_units(id),
  phone VARCHAR(50),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create tickets table
CREATE TABLE tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number VARCHAR(50) UNIQUE NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  status ticket_status DEFAULT 'nuevo' NOT NULL,
  priority ticket_priority DEFAULT 'media' NOT NULL,
  category_id UUID REFERENCES ticket_categories(id),
  client_id UUID REFERENCES helpdesk_clients(id) NOT NULL,
  assigned_to UUID REFERENCES profiles(id),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  closed_at TIMESTAMP WITH TIME ZONE
);

-- Create ticket comments table
CREATE TABLE ticket_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id),
  comment TEXT NOT NULL,
  is_internal BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create ticket attachments table
CREATE TABLE ticket_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE NOT NULL,
  file_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  uploaded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create helpdesk news table
CREATE TABLE helpdesk_news (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  author_id UUID REFERENCES profiles(id) NOT NULL,
  published_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create knowledge articles table
CREATE TABLE knowledge_articles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  content TEXT NOT NULL,
  category_id UUID REFERENCES ticket_categories(id),
  author_id UUID REFERENCES profiles(id) NOT NULL,
  views INTEGER DEFAULT 0,
  published BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create function to generate ticket numbers
CREATE OR REPLACE FUNCTION generate_ticket_number()
RETURNS TRIGGER AS $$
DECLARE
  next_number INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_number FROM 5) AS INTEGER)), 0) + 1
  INTO next_number
  FROM tickets;
  
  NEW.ticket_number := 'TCK-' || LPAD(next_number::TEXT, 6, '0');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for ticket number generation
CREATE TRIGGER generate_ticket_number_trigger
BEFORE INSERT ON tickets
FOR EACH ROW
WHEN (NEW.ticket_number IS NULL)
EXECUTE FUNCTION generate_ticket_number();

-- Create triggers for updated_at
CREATE TRIGGER update_ticket_categories_updated_at
BEFORE UPDATE ON ticket_categories
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_helpdesk_clients_updated_at
BEFORE UPDATE ON helpdesk_clients
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tickets_updated_at
BEFORE UPDATE ON tickets
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_helpdesk_news_updated_at
BEFORE UPDATE ON helpdesk_news
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_articles_updated_at
BEFORE UPDATE ON knowledge_articles
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Enable RLS
ALTER TABLE ticket_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE helpdesk_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ticket_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE helpdesk_news ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_articles ENABLE ROW LEVEL SECURITY;

-- RLS Policies for ticket_categories
CREATE POLICY "Admins can manage ticket categories"
ON ticket_categories FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view ticket categories"
ON ticket_categories FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);

-- RLS Policies for helpdesk_clients
CREATE POLICY "Admins can manage helpdesk clients"
ON helpdesk_clients FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view helpdesk clients"
ON helpdesk_clients FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);

-- RLS Policies for tickets
CREATE POLICY "Admins can manage all tickets"
ON tickets FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view tickets"
ON tickets FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);

-- RLS Policies for ticket_comments
CREATE POLICY "Admins can manage ticket comments"
ON ticket_comments FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view ticket comments"
ON ticket_comments FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);

-- RLS Policies for ticket_attachments
CREATE POLICY "Admins can manage ticket attachments"
ON ticket_attachments FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view ticket attachments"
ON ticket_attachments FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);

-- RLS Policies for helpdesk_news
CREATE POLICY "Admins can manage helpdesk news"
ON helpdesk_news FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view helpdesk news"
ON helpdesk_news FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL);

-- RLS Policies for knowledge_articles
CREATE POLICY "Admins can manage knowledge articles"
ON knowledge_articles FOR ALL
TO authenticated
USING (is_admin())
WITH CHECK (is_admin());

CREATE POLICY "Authenticated users can view published knowledge articles"
ON knowledge_articles FOR SELECT
TO authenticated
USING (auth.uid() IS NOT NULL AND (published = true OR is_admin()));

-- Insert default ticket categories
INSERT INTO ticket_categories (name, description, color) VALUES
('Soporte Técnico', 'Problemas técnicos con equipos o sistemas', '#3B82F6'),
('Solicitud de Servicio', 'Solicitudes de nuevos servicios o recursos', '#10B981'),
('Incidente', 'Incidentes que requieren atención inmediata', '#EF4444'),
('Consulta', 'Consultas generales o información', '#F59E0B'),
('Mantenimiento', 'Solicitudes de mantenimiento preventivo o correctivo', '#8B5CF6');
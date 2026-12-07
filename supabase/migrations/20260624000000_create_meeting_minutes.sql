-- Create meeting_series for grouping recurring meetings
CREATE TABLE IF NOT EXISTS meeting_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  frequency TEXT CHECK (frequency IN ('semanal', 'quincenal', 'mensual', 'bimestral', 'trimestral')),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Create meeting_templates for predefined meeting formats
CREATE TABLE IF NOT EXISTS meeting_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  default_location TEXT,
  default_agenda JSONB,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Main meeting minutes table
CREATE TABLE IF NOT EXISTS meeting_minutes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  date TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  location TEXT,
  meeting_url TEXT,
  series_id UUID REFERENCES meeting_series(id),
  template_id UUID REFERENCES meeting_templates(id),
  summary TEXT,
  decisions TEXT,
  notes TEXT,
  next_meeting_date TIMESTAMPTZ,
  next_meeting_notes TEXT,
  status TEXT DEFAULT 'borrador' CHECK (status IN ('borrador', 'publicada', 'firmada')),
  created_by UUID REFERENCES profiles(id) NOT NULL,
  signed_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Meeting attendees
CREATE TABLE IF NOT EXISTS meeting_attendees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID REFERENCES meeting_minutes(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id) NOT NULL,
  role TEXT,
  status TEXT DEFAULT 'presente' CHECK (status IN ('presente', 'ausente_justificado')),
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(meeting_id, user_id)
);

-- Agenda items
CREATE TABLE IF NOT EXISTS meeting_agenda_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID REFERENCES meeting_minutes(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  sort_order INTEGER DEFAULT 0,
  duration_minutes INTEGER,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Action items / tasks derived from meeting
CREATE TABLE IF NOT EXISTS meeting_action_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID REFERENCES meeting_minutes(id) ON DELETE CASCADE NOT NULL,
  description TEXT NOT NULL,
  assigned_to UUID REFERENCES profiles(id),
  deadline DATE,
  priority TEXT DEFAULT 'media' CHECK (priority IN ('baja', 'media', 'alta', 'urgente')),
  status TEXT DEFAULT 'pendiente' CHECK (status IN ('pendiente', 'en_progreso', 'completada', 'cancelada')),
  completed_at TIMESTAMPTZ,
  completed_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Link action items to help desk tickets
CREATE TABLE IF NOT EXISTS meeting_action_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_item_id UUID REFERENCES meeting_action_items(id) ON DELETE CASCADE NOT NULL,
  ticket_id UUID REFERENCES tickets(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(action_item_id, ticket_id)
);

-- Link action items to maintenance activities
CREATE TABLE IF NOT EXISTS meeting_action_maintenance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action_item_id UUID REFERENCES meeting_action_items(id) ON DELETE CASCADE NOT NULL,
  maintenance_id UUID REFERENCES maintenance_schedules(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(action_item_id, maintenance_id)
);

-- Enable Row Level Security
ALTER TABLE meeting_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_minutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_attendees ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_agenda_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_action_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_action_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_action_maintenance ENABLE ROW LEVEL SECURITY;

-- RLS Policies for meeting_minutes
CREATE POLICY "Todos pueden ver minutas" ON meeting_minutes
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden crear minutas" ON meeting_minutes
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

CREATE POLICY "Admin y tecnico pueden editar minutas" ON meeting_minutes
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

CREATE POLICY "Admin y tecnico pueden eliminar minutas" ON meeting_minutes
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

-- RLS Policies for meeting_attendees
CREATE POLICY "Todos pueden ver asistentes" ON meeting_attendees
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden gestionar asistentes" ON meeting_attendees
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

CREATE POLICY "Admin y tecnico pueden editar asistentes" ON meeting_attendees
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

CREATE POLICY "Admin y tecnico pueden eliminar asistentes" ON meeting_attendees
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

-- RLS Policies for meeting_agenda_items
CREATE POLICY "Todos pueden ver agenda" ON meeting_agenda_items
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden gestionar agenda" ON meeting_agenda_items
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

-- RLS Policies for meeting_action_items
CREATE POLICY "Todos pueden ver acciones" ON meeting_action_items
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden gestionar acciones" ON meeting_action_items
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

-- RLS Policies for meeting_series
CREATE POLICY "Todos pueden ver series" ON meeting_series
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden gestionar series" ON meeting_series
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

-- RLS Policies for meeting_templates
CREATE POLICY "Todos pueden ver plantillas" ON meeting_templates
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden gestionar plantillas" ON meeting_templates
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

-- RLS Policies for meeting_action_tickets
CREATE POLICY "Todos pueden ver vinculos tickets" ON meeting_action_tickets
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden gestionar vinculos tickets" ON meeting_action_tickets
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

-- RLS Policies for meeting_action_maintenance
CREATE POLICY "Todos pueden ver vinculos mantenimiento" ON meeting_action_maintenance
  FOR SELECT USING (true);

CREATE POLICY "Admin y tecnico pueden gestionar vinculos mantenimiento" ON meeting_action_maintenance
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'tecnico'))
  );

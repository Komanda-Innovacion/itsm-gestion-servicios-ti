export type MeetingStatus = "borrador" | "publicada" | "firmada";
export type MeetingType = "external" | "l10";
export type MeetingScope = "external" | "internal";
export type AttendanceStatus = "presente" | "ausente_justificado";
export type ActionItemStatus = "pendiente" | "en_progreso" | "completada" | "cancelada";
export type ActionPriority = "baja" | "media" | "alta" | "urgente";

export interface MeetingSeries {
  id: string;
  name: string;
  description: string | null;
  frequency: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MeetingTemplate {
  id: string;
  name: string;
  description: string | null;
  default_location: string | null;
  default_agenda: { title: string; duration_minutes?: number }[] | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MeetingMinute {
  id: string;
  title: string;
  date: string;
  end_time: string | null;
  location: string | null;
  meeting_url: string | null;
  series_id: string | null;
  template_id: string | null;
  summary: string | null;
  decisions: string | null;
  notes: string | null;
  next_meeting_date: string | null;
  next_meeting_notes: string | null;
  status: MeetingStatus;
  meeting_type?: MeetingType;
  meeting_scope?: MeetingScope;
  created_by: string;
  signed_by: string | null;
  created_at: string;
  updated_at: string;
  series?: MeetingSeries;
  template?: MeetingTemplate;
  attendees?: MeetingAttendee[];
  agenda_items?: MeetingAgendaItem[];
  action_items?: MeetingActionItem[];
  creator?: { id: string; full_name: string | null; email?: string };
  signer?: { id: string; full_name: string | null; email?: string };
}

export interface MeetingAttendee {
  id: string;
  meeting_id: string;
  user_id: string | null;
  guest_name: string | null;
  guest_email: string | null;
  role: string | null;
  status: AttendanceStatus;
  profile?: { id: string; full_name: string | null; username?: string };
}

export interface MeetingAgendaItem {
  id: string;
  meeting_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  duration_minutes: number | null;
}

export interface MeetingActionItem {
  id: string;
  meeting_id: string;
  description: string;
  assigned_to: string | null;
  guest_assigned_to: string | null;
  deadline: string | null;
  priority: ActionPriority;
  status: ActionItemStatus;
  completed_at: string | null;
  completed_by: string | null;
  acuerdo_id: string | null;
  created_at: string;
  updated_at: string;
  assignee?: { id: string; full_name: string | null; email?: string };
  tickets?: { id: string; ticket_id: string }[];
  maintenance_activities?: { id: string; maintenance_id: string }[];
}

export type MeetingMinutesFilterStatus = "todas" | MeetingStatus;

export interface MeetingMinutesFilters {
  search?: string;
  status?: MeetingMinutesFilterStatus;
  series_id?: string;
  date_from?: string;
  date_to?: string;
  meeting_type?: MeetingType;
  meeting_scope?: MeetingScope;
}

export interface CreateMeetingMinuteInput {
  title: string;
  date: string;
  end_time?: string | null;
  location?: string | null;
  meeting_url?: string | null;
  series_id?: string | null;
  template_id?: string | null;
  summary?: string | null;
  decisions?: string | null;
  notes?: string | null;
  next_meeting_date?: string | null;
  next_meeting_notes?: string | null;
  status?: MeetingStatus;
  meeting_type?: MeetingType;
  meeting_scope?: MeetingScope;
  signed_by?: string | null;
  attendees: {
    user_id?: string;
    guest_name?: string;
    guest_email?: string;
    role?: string;
    status?: AttendanceStatus;
  }[];
  agenda_items: {
    title: string;
    description?: string;
    sort_order: number;
    duration_minutes?: number;
  }[];
  action_items: {
    description: string;
    assigned_to?: string;
    guest_assigned_to?: string;
    deadline?: string;
    priority?: ActionPriority;
  }[];
}

export interface UpdateMeetingMinuteInput {
  title?: string;
  date?: string;
  end_time?: string | null;
  location?: string | null;
  meeting_url?: string | null;
  series_id?: string | null;
  template_id?: string | null;
  summary?: string | null;
  decisions?: string | null;
  notes?: string | null;
  next_meeting_date?: string | null;
  next_meeting_notes?: string | null;
  status?: MeetingStatus;
  meeting_type?: MeetingType;
  meeting_scope?: MeetingScope;
  signed_by?: string | null;
  attendees?: {
    user_id?: string;
    guest_name?: string;
    guest_email?: string;
    role?: string;
    status?: AttendanceStatus;
  }[];
  agenda_items?: {
    title: string;
    description?: string;
    sort_order: number;
    duration_minutes?: number;
  }[];
  action_items?: {
    id?: string;
    description: string;
    assigned_to?: string;
    guest_assigned_to?: string;
    deadline?: string;
    priority?: ActionPriority;
  }[];
}

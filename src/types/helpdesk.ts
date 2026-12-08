export type TicketStatus = "sin_asignar" | "nuevo" | "abierto" | "pendiente" | "cerrado";

export type TicketPriority = "baja" | "media" | "alta" | "critica";

export type TicketChannel = "email" | "manual" | "phone";

export type PhoneAttentionType =
  | "support"
  | "consultation"
  | "configuration"
  | "incident"
  | "request"
  | "follow_up";

export type PhoneAttentionResult = "resolved" | "partially_resolved" | "follow_up";

export interface TicketCategory {
  id: string;
  name: string;
  description?: string;
  color: string;
  keywords?: string[];
  requires_asset?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface HelpdeskClient {
  id: string;
  full_name: string;
  email: string;
  business_unit_id?: string;
  phone?: string;
  notes?: string;
  has_global_asset_access?: boolean;
  created_at?: string;
  updated_at?: string;
  business_units?: {
    name: string;
  };
}

export interface TicketAsset {
  id: string;
  serial_number: string;
  brand: string;
  model: string;
  description: string;
  equipment_types?: { name: string };
  business_units?: { name: string };
}

export interface Ticket {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  description_html?: string | null; // HTML version for emails with embedded images/signatures
  status: TicketStatus;
  priority: TicketPriority;
  channel?: TicketChannel;
  category_id?: string;
  categoria_sugerida_id?: string | null;
  client_id: string;
  asset_id?: string | null;
  assigned_to?: string | null;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  closed_at?: string;
  merged_into?: string | null;
  merged_at?: string | null;
  // External (unregistered) sender info for tickets created from inbound emails
  // without a matching helpdesk_clients row. Used as fallback when client_id is null.
  sender_email?: string | null;
  sender_name?: string | null;
  ticket_categories?: TicketCategory;
  helpdesk_clients?: HelpdeskClient;
  assets?: TicketAsset;
  profiles?: {
    full_name?: string;
    username?: string;
  };
  assigned_profile?: {
    full_name?: string;
    username?: string;
  };
  phone_attention?: TicketPhoneAttention | null;
}

export interface TicketPhoneAttention {
  id: string;
  ticket_id: string;
  attended_at: string;
  started_at?: string | null;
  ended_at?: string | null;
  duration_minutes?: number | null;
  receiver_id?: string | null;
  technician_id?: string | null;
  contact_phone?: string | null;
  attention_type: PhoneAttentionType;
  user_report: string;
  technical_observations?: string | null;
  diagnosis?: string | null;
  activities?: string | null;
  solution?: string | null;
  additional_observations?: string | null;
  result: PhoneAttentionResult;
  pending_work?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
  receiver?: { full_name?: string | null; username?: string | null } | null;
  technician?: { full_name?: string | null; username?: string | null } | null;
}

export interface TicketComment {
  id: string;
  ticket_id: string;
  user_id?: string;
  comment: string;
  is_internal: boolean;
  created_at?: string;
  profiles?: {
    full_name?: string;
    username?: string;
    avatar_url?: string;
  };
}

export type TicketHistoryAction =
  | "creado"
  | "atencion_telefonica"
  | "comentario"
  | "asignacion"
  | "estatus"
  | "categoria"
  | "prioridad"
  | "cliente"
  | "activo"
  | "adjunto"
  | "fusion"
  | "reapertura"
  | "edicion";

export type TicketHistoryActorType = "usuario" | "sistema" | "email";

export interface TicketHistory {
  id: string;
  ticket_id: string;
  user_id?: string | null;
  actor_nombre?: string | null;
  actor_tipo: TicketHistoryActorType;
  accion: TicketHistoryAction;
  detalle?: string | null;
  campo?: string | null;
  valor_anterior?: string | null;
  valor_nuevo?: string | null;
  comment_id?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at?: string;
  profiles?: {
    full_name?: string;
    username?: string;
    avatar_url?: string;
  };
}

export interface TicketAttachment {
  id: string;
  ticket_id: string;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_at?: string;
  storage_backend?: "supabase" | "cloudinary";
  external_url?: string | null;
}

export interface HelpdeskNews {
  id: string;
  title: string;
  content: string;
  author_id: string;
  category_id?: string;
  published_at?: string;
  created_at?: string;
  updated_at?: string;
  profiles?: {
    full_name?: string;
    username?: string;
  };
  ticket_categories?: TicketCategory;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  content: string;
  description?: string;
  category_id?: string;
  author_id: string;
  views: number;
  published: boolean;
  estado?: "borrador" | "en_revision" | "publicado" | "archivado";
  es_publico?: boolean;
  responsable_id?: string | null;
  fecha_publicacion?: string | null;
  ultima_revision?: string | null;
  tags?: string[];
  source?: string | null;
  ticket_id?: string | null;
  converted_from_ticket?: boolean;
  created_at?: string;
  updated_at?: string;
  ticket_categories?: TicketCategory;
  profiles?: {
    full_name?: string;
    username?: string;
  };
  responsable?: {
    full_name?: string;
    username?: string;
  } | null;
}

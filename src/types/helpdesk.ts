import {
  CANAL_OPTIONS,
  type CanalAlmacenado,
  type CanalOficial,
} from "./channels";

export type TicketStatus = "sin_asignar" | "nuevo" | "abierto" | "pendiente" | "cerrado";

export type TicketPriority = "baja" | "media" | "alta" | "critica";

/** Prioridad calculada automáticamente por SLA/política */
export type CalculatedPriority = "P1_CRITICAL" | "P2_HIGH" | "P3_MEDIUM" | "P4_LOW";

/** Severidad del incidente para cálculo de prioridad */
export type IncidentSeverity = "critical" | "high" | "medium" | "low";

/** Canal oficial de atención/comunicación (catálogo único Komanda). */
export type TicketChannel = CanalOficial;

/** Canal oficial comunicado por el agente al documentar una interacción. */
export type InteractionChannel = CanalOficial;

/** Origen declarado del contenido de la descripción de un ticket manual. */
export type InteractionRole = "customer" | "agent" | "internal";

/** Opciones oficiales: Correo, Llamada, Manual, Presencial, WhatsApp. */
export const INTERACTION_CHANNEL_OPTIONS = CANAL_OPTIONS;

export const INTERACTION_ROLE_OPTIONS: ReadonlyArray<{
  value: InteractionRole;
  label: string;
  description: string;
}> = [
  {
    value: "customer",
    label: "Comunicación del cliente",
    description: "La descripción documenta lo que expresó el cliente.",
  },
  {
    value: "agent",
    label: "Comunicación del agente",
    description: "La descripción es una respuesta o mensaje propio del agente.",
  },
  {
    value: "internal",
    label: "Nota interna administrativa",
    description: "No se analiza como voz del cliente.",
  },
];

/** Resultado de atención telefónica */
export type PhoneAttentionResult = "resolved" | "partially_resolved" | "requires_follow_up";

/** Tipo de atención telefónica */
export type PhoneAttentionType = "support" | "consultation" | "configuration" | "incident" | "request" | "follow_up";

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

/** @deprecated Usar Contact en su lugar. Mantenido para compatibilidad. */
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

/** Plan de póliza (catálogo) */
export interface PolicyPlan {
  id: string;
  code: string;                    // 'vip_24_7' | 'pro' | 'standard' | 'warranty' | 'none'
  name: string;                    // 'VIP 24/7', 'Profesional', 'Estándar', 'Garantía', 'Sin póliza'
  description?: string;
  priority_weight: number;         // 100, 75, 50, 25, 10
  sla_response_minutes: number;    // minutos para primera respuesta
  sla_resolution_hours: number;    // horas para resolución
  color_hex: string;               // color para badge UI
  icon_name?: string;              // nombre icono lucide
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

/** Cuenta / Corporativo / Razón Social */
export interface Account {
  id: string;
  commercial_name: string;         // Nombre comercial
  legal_name?: string;             // Razón social
  rfc?: string;                    // RFC / NIF
  financial_status: "active" | "delinquent" | "suspended";
  notes?: string;
  created_at?: string;
  updated_at?: string;
}

/** Sucursal / Unidad de Negocio */
export interface Branch {
  id: string;
  account_id: string;
  name: string;
  timezone: string;                // ej: 'America/Mexico_City'
  operational_status: "implementation" | "production" | "inactive";
  address?: string;
  phone?: string;
  email?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
  accounts?: Account;              // Join expandido
  service_policies?: ServicePolicy[]; // Pólizas asociadas
}

/** Póliza de Servicio / Contrato SLA por sucursal */
export interface ServicePolicy {
  id: string;
  branch_id: string;
  policy_plan_id: string;
  start_date: string;              // DATE
  end_date?: string | null;        // DATE | null (null = indefinida)
  status: "active" | "expired" | "pending_renewal";
  auto_renew: boolean;
  contract_reference?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
  policy_plans?: PolicyPlan;       // Join expandido
  branches?: Branch;               // Join expandido
  // Campos calculados (vienen de vista v_active_branch_policy)
  is_expired?: boolean;
  account_is_delinquent?: boolean;
}

/** Contacto / Usuario Solicitante (refactor de HelpdeskClient) */
export interface Contact {
  id: string;
  account_id: string;
  full_name: string;
  email?: string;
  phone?: string;
  role: "operator" | "manager" | "corporate" | "billing_approver";
  all_branches_access: boolean;
  is_active: boolean;
  notes?: string;
  created_at?: string;
  updated_at?: string;
  accounts?: Account;              // Join expandido
  contact_branches?: ContactBranch[]; // Sucursales asignadas
}

/** Tabla pivote Contacto ↔ Sucursal */
export interface ContactBranch {
  contact_id: string;
  branch_id: string;
  created_at?: string;
  branches?: Branch;               // Join expandido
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

/** Resultado de calculate_ticket_priority RPC */
export interface TicketPriorityCalculation {
  calculated_priority: CalculatedPriority;
  priority_weight: number;
  sla_due_at: string;
  requires_admin_clearance: boolean;
  policy_tier: string;
  policy_name: string;
  policy_color_hex: string;
  policy_icon_name?: string;
  account_is_delinquent: boolean;
  policy_is_expired: boolean;
  branch_name?: string;
  account_name?: string;
}

/** Rama accesible por un contacto (resultado de get_contact_accessible_branches) */
export interface AccessibleBranch {
  branch_id: string;
  branch_name: string;
  account_id: string;
  account_name: string;
  policy_tier: string;
  policy_name: string;
  policy_color_hex: string;
  policy_icon_name?: string;
  policy_priority_weight: number;
  policy_sla_response_minutes: number;
  policy_status: string;
  is_expired: boolean;
  account_is_delinquent: boolean;
}

/** Llamada asociada a un ticket */
export interface TicketPhoneAttention {
  id: string;
  ticket_id: string;
  call_date: string;
  call_start_time?: string;
  call_end_time?: string;
  call_duration_minutes?: number;
  receiver_technician_id?: string;
  responsible_technician_id?: string;
  attention_type: string;
  result: PhoneAttentionResult;
  diagnosis?: string;
  activities_performed?: string;
  solution_applied?: string;
  notes?: string;
  created_at?: string;
  updated_at?: string;
  // Joins expandidos
  receiver_profile?: { full_name?: string; username?: string };
  responsible_profile?: { full_name?: string; username?: string };
}

/** Helpers para atención telefónica */
export function formatCallDuration(minutes: number | null | undefined): string {
  if (minutes == null) return "—";
  if (minutes === 0) return "< 1 min";
  const hours = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins} min`;
}

export function getPhoneAttentionResultConfig(result: PhoneAttentionResult) {
  const configs: Record<PhoneAttentionResult, { label: string; color: string; icon: React.ReactNode }> = {
    resolved: { 
      label: "Resuelto", 
      color: "text-green-700", 
      icon: "Check" 
    },
    partially_resolved: { 
      label: "Parcialmente resuelto", 
      color: "text-amber-700", 
      icon: "AlertTriangle"
    },
    requires_follow_up: { 
      label: "Requiere seguimiento", 
      color: "text-blue-700", 
      icon: "Clock"
    }
  };
  return configs[result];
}

export function getChannelConfig(channel: TicketChannel | null | undefined) {
  const configs: Record<TicketChannel, { label: string; color: string; icon: React.ReactNode }> = {
    email: { label: "Correo", color: "text-blue-600", icon: "Mail" },
    phone: { label: "Llamada", color: "text-green-600", icon: "Phone" },
    manual: { label: "Manual", color: "text-gray-600", icon: "User" },
    in_person: { label: "Presencial", color: "text-purple-600", icon: "MapPin" },
    whatsapp: { label: "WhatsApp", color: "text-emerald-600", icon: "MessageCircle" },
  };
  return channel && channel in configs
    ? configs[channel]
    : { label: "Sin canal", color: "text-gray-500", icon: "Question" };
}

export interface Ticket {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  description_html?: string | null;
  status: TicketStatus;
  priority: TicketPriority;              // Prioridad manual (legacy)
  category_id?: string;
  categoria_sugerida_id?: string | null;
  client_id: string;                     // FK legacy helpdesk_clients
  asset_id?: string | null;
  assigned_to?: string | null;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
  closed_at?: string;
  merged_into?: string | null;
  merged_at?: string | null;
  sender_email?: string | null;          // Email del remitente (email tickets)
  sender_name?: string | null;           // Nombre del remitente (email tickets)
  // Canal oficial de creación/origen del ticket
  channel?: TicketChannel | null;
  // Declaración explícita de comunicación documentada en tickets manuales
  // (admite valores históricos `other` solo para lectura)
  interaction_channel?: CanalAlmacenado | null;
  interaction_role?: InteractionRole | null;
  // Campos nuevos B2B
  contact_id?: string | null;            // FK contacts (quién reporta)
  branch_id?: string | null;             // FK branches (dónde ocurre)
  policy_tier_snapshot?: string | null;  // Code del plan al crear ticket
  calculated_priority?: CalculatedPriority | null; // Prioridad auto-calculada
  sla_due_at?: string | null;            // Timestamp límite primera respuesta
  requires_admin_clearance?: boolean;    // Flag bloqueo admin
  incident_severity?: IncidentSeverity | null; // Severidad para cálculo
  // Joins expandidos
  ticket_categories?: TicketCategory;
  helpdesk_clients?: HelpdeskClient;     // Legacy
  contacts?: Contact;                    // Nuevo
  branches?: Branch;                     // Nuevo
  accounts?: Account;                    // Nuevo (via branch)
  policy_plans?: PolicyPlan;             // Nuevo (via policy_tier_snapshot)
  assets?: TicketAsset;
  ticket_phone_attentions?: TicketPhoneAttention[]; // Nuevo: datos de llamada
  profiles?: {
    full_name?: string;
    username?: string;
  };
  assigned_profile?: {
    full_name?: string;
    username?: string;
  };
}

/** Helper para obtener badge de prioridad calculada */
export function getCalculatedPriorityConfig(priority: CalculatedPriority | null | undefined) {
  const configs: Record<CalculatedPriority, { label: string; color: string; bgColor: string; borderColor: string }> = {
    P1_CRITICAL: { label: "P1 Crítica", color: "text-red-700", bgColor: "bg-red-100", borderColor: "border-red-300" },
    P2_HIGH:     { label: "P2 Alta",    color: "text-orange-700", bgColor: "bg-orange-100", borderColor: "border-orange-300" },
    P3_MEDIUM:   { label: "P3 Media",   color: "text-blue-700", bgColor: "bg-blue-100", borderColor: "border-blue-300" },
    P4_LOW:      { label: "P4 Baja",    color: "text-gray-700", bgColor: "bg-gray-100", borderColor: "border-gray-300" },
  };
  return priority ? configs[priority] : { label: "—", color: "text-muted-foreground", bgColor: "bg-transparent", borderColor: "border-transparent" };
}

/** Helper para obtener badge de plan de póliza */
export function getPolicyPlanConfig(plan: PolicyPlan | null | undefined) {
  if (!plan) return { label: "Sin póliza", color: "text-gray-600", bgColor: "bg-gray-100", borderColor: "border-gray-300" };
  return {
    label: plan.name,
    color: plan.color_hex,
    bgColor: `${plan.color_hex}20`,
    borderColor: plan.color_hex,
    icon: plan.icon_name,
  };
}

/** Helper para formatear SLA due_at */
export function formatSLADueAt(slaDueAt: string | null | undefined): { text: string; isOverdue: boolean; isWarning: boolean } {
  if (!slaDueAt) return { text: "Sin SLA", isOverdue: false, isWarning: false };
  const due = new Date(slaDueAt);
  const now = new Date();
  const diffMs = due.getTime() - now.getTime();
  const diffHours = diffMs / (1000 * 60 * 60);
  const isOverdue = diffMs < 0;
  const isWarning = diffHours > 0 && diffHours <= 2; // Alerta 2h antes
  
  if (isOverdue) {
    const overdueHours = Math.abs(diffHours);
    return { 
      text: `VENCIDO hace ${overdueHours < 1 ? Math.round(-diffMs / 60000) + " min" : overdueHours.toFixed(1) + " h"}`, 
      isOverdue: true, 
      isWarning: false 
    };
  }
  return { 
    text: `${diffHours < 1 ? Math.round(diffMs / 60000) + " min" : diffHours < 24 ? diffHours.toFixed(1) + " h" : (diffHours / 24).toFixed(1) + " d"}`, 
    isOverdue: false, 
    isWarning 
  };
}

export interface TicketComment {
  id: string;
  ticket_id: string;
  user_id?: string | null;
  comment: string;
  is_internal: boolean;
  created_at?: string;
  metadata?: Record<string, unknown> | null;
  profiles?: {
    full_name?: string;
    username?: string;
    avatar_url?: string;
  };
}

export type TicketHistoryAction =
  | "creado"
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
  | "edicion"
  | "atencion_telefonica";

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
/**
 * Texto compacto de SLA para celdas de tabla: "SLA -19.7h" si está vencido,
 * "SLA 1.5h" si está por vencer o "SLA 6.0h" si sigue en tiempo.
 */
export function formatCompactSLADueAt(slaDueAt: string | null | undefined): {
  text: string;
  isOverdue: boolean;
  isWarning: boolean;
} {
  const base = formatSLADueAt(slaDueAt);
  if (!slaDueAt) return { text: "SLA —", isOverdue: false, isWarning: false };

  const diffMs = new Date(slaDueAt).getTime() - Date.now();
  const absMinutes = Math.abs(diffMs) / 60_000;
  const value =
    absMinutes < 60
      ? `${Math.max(1, Math.round(absMinutes))}m`
      : `${(absMinutes / 60).toFixed(1)}h`;

  return {
    text: base.isOverdue ? `SLA -${value}` : `SLA ${value}`,
    isOverdue: base.isOverdue,
    isWarning: base.isWarning,
  };
}

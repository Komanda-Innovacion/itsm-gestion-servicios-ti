export type AcuerdoPrioridad = "baja" | "media" | "alta" | "critica";
export type AcuerdoOrigen =
  | "minuta"
  | "proyecto"
  | "direccion"
  | "proveedor"
  | "help_desk"
  | "compra"
  | "otro";
export type AcuerdoEstado =
  | "pendiente"
  | "en_proceso"
  | "en_espera"
  | "completado"
  | "cancelado"
  | "vencido";
export type ComentarioTipo = "seguimiento" | "observacion" | "bloqueo" | "avance";
export type RelacionTipo =
  | "minuta"
  | "ticket"
  | "compra"
  | "mantenimiento"
  | "proyecto"
  | "proveedor";
export type NotificacionTipo =
  | "proximo_vencer_7d"
  | "proximo_vencer_3d"
  | "proximo_vencer_1d"
  | "vencimiento"
  | "vencido"
  | "cambio_estado"
  | "asignacion";

export interface Acuerdo {
  id: string;
  folio: string;
  titulo: string;
  descripcion: string | null;
  responsable_principal: string | null;
  guest_responsable: string | null;
  area: string | null;
  prioridad: AcuerdoPrioridad;
  origen: AcuerdoOrigen;
  origen_id: string | null;
  estado: AcuerdoEstado;
  porcentaje_avance: number;
  fecha_creacion: string;
  fecha_compromiso: string | null;
  fecha_completado: string | null;
  observaciones: string | null;
  proyecto: string | null;
  unidad_negocio_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  responsable?: { id: string; full_name: string | null; email?: string };
  creador?: { id: string; full_name: string | null; email?: string };
  unidad_negocio?: { id: string; name: string };
  participantes?: AcuerdoParticipante[];
  comentarios?: AcuerdoComentario[];
  adjuntos?: AcuerdoAdjunto[];
  historial?: AcuerdoHistorial[];
  relaciones?: AcuerdoRelacion[];
}

export interface AcuerdoParticipante {
  id: string;
  acuerdo_id: string;
  user_id: string;
  rol: string | null;
  created_at: string;
  profile?: { id: string; full_name: string | null; email?: string };
}

export interface AcuerdoComentario {
  id: string;
  acuerdo_id: string;
  user_id: string;
  comentario: string;
  tipo: ComentarioTipo;
  created_at: string;
  user?: { id: string; full_name: string | null; email?: string };
}

export interface AcuerdoAdjunto {
  id: string;
  acuerdo_id: string;
  nombre_archivo: string;
  tipo_archivo: string;
  tamano_bytes: number | null;
  url: string;
  user_id: string | null;
  created_at: string;
}

export interface AcuerdoHistorial {
  id: string;
  acuerdo_id: string;
  user_id: string | null;
  accion: string;
  descripcion: string | null;
  valor_anterior: string | null;
  valor_nuevo: string | null;
  created_at: string;
  user?: { id: string; full_name: string | null; email?: string };
}

export interface AcuerdoRelacion {
  id: string;
  acuerdo_id: string;
  entidad_tipo: RelacionTipo;
  entidad_id: string;
  created_at: string;
}

export interface AcuerdoNotificacion {
  id: string;
  acuerdo_id: string;
  tipo: NotificacionTipo;
  user_id: string | null;
  enviado: boolean;
  fecha_envio: string | null;
  created_at: string;
}

export interface AcuerdoDashboardData {
  total: number;
  pendientes: number;
  en_proceso: number;
  completados: number;
  vencidos: number;
  proximos_vencer: number;
  cumplimiento_mensual: { mes: string; completados: number; total: number }[];
  por_estado: { estado: string; count: number }[];
  por_area: { area: string; count: number }[];
  por_prioridad: { prioridad: string; count: number }[];
  top_responsables: { user_id: string; nombre: string; completados: number; total: number }[];
}

export interface AcuerdoFilters {
  search?: string;
  estado?: AcuerdoEstado | "todos";
  responsable?: string;
  area?: string;
  prioridad?: AcuerdoPrioridad | "todas";
  fecha_compromiso_desde?: string;
  fecha_compromiso_hasta?: string;
  proyecto?: string;
  unidad_negocio?: string;
  serie_id?: string | "todas";
  origen?: AcuerdoOrigen | "todos";
}

export interface CreateAcuerdoInput {
  titulo: string;
  descripcion?: string | null;
  responsable_principal?: string | null;
  guest_responsable?: string | null;
  area?: string | null;
  prioridad?: AcuerdoPrioridad;
  origen: AcuerdoOrigen;
  origen_id?: string | null;
  fecha_compromiso?: string | null;
  observaciones?: string | null;
  proyecto?: string | null;
  unidad_negocio_id?: string | null;
  participantes?: string[];
  action_items?: {
    description: string;
    assigned_to?: string;
    deadline?: string;
    priority?: string;
  }[];
}

export interface UpdateAcuerdoInput {
  titulo?: string;
  descripcion?: string | null;
  responsable_principal?: string | null;
  guest_responsable?: string | null;
  area?: string | null;
  prioridad?: AcuerdoPrioridad;
  origen?: AcuerdoOrigen;
  origen_id?: string | null;
  estado?: AcuerdoEstado;
  porcentaje_avance?: number;
  fecha_compromiso?: string | null;
  observaciones?: string | null;
  proyecto?: string | null;
  unidad_negocio_id?: string | null;
  participantes?: string[];
}

export const ACUERDO_ESTADO_CONFIG: Record<
  AcuerdoEstado,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" | "warning" }
> = {
  pendiente: { label: "Pendiente", variant: "secondary" },
  en_proceso: { label: "En Proceso", variant: "default" },
  en_espera: { label: "En Espera", variant: "outline" },
  completado: { label: "Completado", variant: "default" },
  cancelado: { label: "Cancelado", variant: "secondary" },
  vencido: { label: "Vencido", variant: "destructive" },
};

export const ACUERDO_PRIORIDAD_CONFIG: Record<
  AcuerdoPrioridad,
  { label: string; variant: "default" | "secondary" | "destructive" | "outline" | "warning" }
> = {
  baja: { label: "Baja", variant: "secondary" },
  media: { label: "Media", variant: "default" },
  alta: { label: "Alta", variant: "destructive" },
  critica: { label: "Crítica", variant: "destructive" },
};

export const ACUERDO_ORIGEN_LABELS: Record<AcuerdoOrigen, string> = {
  minuta: "Minuta",
  proyecto: "Proyecto",
  direccion: "Dirección",
  proveedor: "Proveedor",
  help_desk: "Help Desk",
  compra: "Compra",
  otro: "Otro",
};

/**
 * Tipos del módulo de Gestión de Servicios (suscripciones recurrentes).
 * Nota: al regenerar `src/types/database.ts` con `supabase gen types`, estas
 * interfaces deben alinearse con las tablas subscription_*.
 */

export type EstadoSuscripcion =
  | "activa"
  | "proxima_vencer"
  | "pendiente_renovacion"
  | "vencida"
  | "suspendida"
  | "cancelada";

export type Periodicidad =
  | "mensual"
  | "bimestral"
  | "trimestral"
  | "semestral"
  | "anual"
  | "bienal"
  | "personalizada";

export type EstadoPago = "pendiente" | "realizado" | "vencido" | "cancelado";

export type TipoAdjunto = "contrato" | "factura" | "comprobante" | "documento";

export type EventoSubscripcion =
  | "suscripcion_creada"
  | "proxima_vencer"
  | "vencida"
  | "renovacion_confirmada"
  | "pago_registrado"
  | "pago_pendiente"
  | "pago_vencido"
  | "cancelada"
  | "cambio_proveedor"
  | "cambio_importe"
  | "error_notificacion";

export type CanalNotificacion = "email" | "slack";

export type EstadoNotificacion = "pendiente" | "enviado" | "fallido" | "reintentando" | "cancelado";

export interface CategoriaSuscripcion {
  id: string;
  nombre: string;
  descripcion?: string | null;
  orden?: number | null;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ProveedorSuscripcion {
  id: string;
  nombre: string;
  razon_social?: string | null;
  contacto_nombre?: string | null;
  contacto_email?: string | null;
  contacto_telefono?: string | null;
  url_panel?: string | null;
  notas?: string | null;
  supplier_id?: string | null;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Suscripcion {
  id: string;
  nombre: string;
  categoria_id?: string | null;
  proveedor_id?: string | null;
  descripcion?: string | null;
  url_panel?: string | null;
  cuenta?: string | null;
  responsable_id?: string | null;
  business_unit_id?: string | null;
  estado: EstadoSuscripcion;
  fecha_contratacion?: string | null;
  fecha_inicio?: string | null;
  fecha_vencimiento?: string | null;
  fecha_proxima_renovacion?: string | null;
  periodicidad: Periodicidad;
  dias_periodicidad?: number | null;
  importe: number;
  moneda: string;
  impuestos_pct: number;
  metodo_pago?: string | null;
  proximo_cargo?: string | null;
  renovacion_automatica: boolean;
  periodo_cancelacion_dias?: number | null;
  referencia_contrato?: string | null;
  observaciones?: string | null;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
  /** Alias del select (responsable:profiles!responsable_id) */
  responsable?:
    | { full_name?: string | null; username?: string | null }
    | { full_name?: string | null; username?: string | null }[];
  // Relaciones (joins con nombres de tabla)
  subscription_providers?: ProveedorSuscripcion | ProveedorSuscripcion[];
  subscription_categories?: CategoriaSuscripcion | CategoriaSuscripcion[];
  profiles?:
    | { full_name?: string | null; username?: string | null }
    | { full_name?: string | null; username?: string | null }[];
  business_units?: { id?: string; name?: string } | { id?: string; name?: string }[];
}

export interface PagoSuscripcion {
  id: string;
  subscription_id: string;
  pago_status: EstadoPago;
  fecha_pago?: string | null;
  importe: number;
  moneda: string;
  periodo_desde?: string | null;
  periodo_hasta?: string | null;
  metodo_pago?: string | null;
  referencia?: string | null;
  usuario_registro?: string | null;
  observaciones?: string | null;
  created_at?: string;
  updated_at?: string;
  subscriptions?: Suscripcion | Suscripcion[];
}

export interface AdjuntoSuscripcion {
  id: string;
  subscription_id: string;
  payment_id?: string | null;
  tipo: TipoAdjunto;
  file_name: string;
  mime_type?: string | null;
  size_bytes?: number | null;
  storage_path: string;
  storage_backend: "supabase" | "cloudinary";
  external_url?: string | null;
  subido_por?: string | null;
  created_at?: string;
}

export interface Remitente {
  id: string;
  nombre: string;
  direccion: string;
  uso: string;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Destinatario {
  id: string;
  nombre: string;
  email: string;
  area?: string | null;
  tipos_evento: EventoSubscripcion[];
  categorias: string[];
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ReglaNotificacion {
  id: string;
  nombre: string;
  evento: EventoSubscripcion;
  dias_anticipacion?: number | null;
  categorias: string[];
  canales: CanalNotificacion[];
  recipients: string[];
  activo: boolean;
  prioridad: number;
  created_at?: string;
  updated_at?: string;
}

export interface PlantillaNotificacion {
  id: string;
  evento: EventoSubscripcion;
  canal: CanalNotificacion;
  asunto?: string | null;
  titulo?: string | null;
  cuerpo: string;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface ConfigNotificaciones {
  id: 1;
  zona_horaria: string;
  canal_email: boolean;
  canal_slack: boolean;
  eventos_activos: EventoSubscripcion[];
  default_sender_id?: string | null;
  actualizado_por?: string | null;
  updated_at?: string;
}

export interface LogNotificacion {
  id: string;
  dedupe_key: string;
  subscription_id?: string | null;
  rule_id?: string | null;
  evento: EventoSubscripcion;
  canal: CanalNotificacion;
  destinatario?: string | null;
  asunto?: string | null;
  fecha_objetivo?: string | null;
  fecha_generada: string;
  fecha_enviada?: string | null;
  estado: EstadoNotificacion;
  respuesta?: string | null;
  intentos: number;
  proximo_reintento?: string | null;
  error?: string | null;
  created_at?: string;
  subscriptions?: Suscripcion | Suscripcion[];
}

export interface EjecucionCron {
  id: string;
  fecha_programada: string;
  inicio: string;
  fin?: string | null;
  estado: string;
  procesadas: number;
  alertas_generadas: number;
  emails_enviados: number;
  slack_enviados: number;
  fallos: number;
  error?: string | null;
  detalle?: Record<string, unknown> | null;
}

/** Etiquetas en español para la UI */
export const ETIQUETAS_ESTADO: Record<EstadoSuscripcion, string> = {
  activa: "Activa",
  proxima_vencer: "Próxima a vencer",
  pendiente_renovacion: "Pendiente de renovación",
  vencida: "Vencida",
  suspendida: "Suspendida",
  cancelada: "Cancelada",
};

export const ETIQUETAS_PAGO: Record<EstadoPago, string> = {
  pendiente: "Pendiente",
  realizado: "Realizado",
  vencido: "Vencido",
  cancelado: "Cancelado",
};

export const ETIQUETAS_EVENTO: Record<EventoSubscripcion, string> = {
  suscripcion_creada: "Nueva suscripción",
  proxima_vencer: "Próxima a vencer",
  vencida: "Vencida",
  renovacion_confirmada: "Renovación confirmada",
  pago_registrado: "Pago registrado",
  pago_pendiente: "Pago pendiente",
  pago_vencido: "Pago vencido",
  cancelada: "Servicio cancelado",
  cambio_proveedor: "Cambio de proveedor",
  cambio_importe: "Cambio de importe",
  error_notificacion: "Error de notificación",
};

export const ETIQUETAS_NOTIFICACION: Record<EstadoNotificacion, string> = {
  pendiente: "Pendiente",
  enviado: "Enviada",
  fallido: "Fallida",
  reintentando: "Reintentando",
  cancelado: "Cancelada",
};

/** Estados posibles de una ejecución del ciclo programado (subscription_cron_runs). */
export type EstadoEjecucion = "exitoso" | "parcial" | "error" | "en_proceso";

export const ETIQUETAS_EJECUCION: Record<EstadoEjecucion, string> = {
  exitoso: "Exitosa",
  parcial: "Con fallos",
  error: "Con error",
  en_proceso: "En proceso",
};

export const ETIQUETAS_PERIODICIDAD: Record<Periodicidad, string> = {
  mensual: "Mensual",
  bimestral: "Bimestral",
  trimestral: "Trimestral",
  semestral: "Semestral",
  anual: "Anual",
  bienal: "Bienal",
  personalizada: "Personalizada",
};

import type { AuditLogEntry, AuditOutcome, AuditSeverity } from "@/types/audit";

export const ACTION_LABELS: Record<string, string> = {
  CREATE: "Crear",
  READ: "Consultar",
  UPDATE: "Modificar",
  DELETE: "Eliminar",
  LOGIN: "Iniciar sesión",
  LOGOUT: "Cerrar sesión",
  LOGIN_FAILED: "Intento de acceso fallido",
  EXPORT: "Exportar",
  PRINT: "Imprimir",
  ASSIGN: "Asignar",
  APPROVE: "Aprobar",
  REJECT: "Rechazar",
  RESTORE: "Restaurar",
  TRANSFER_REQUESTED: "Transferencia solicitada",
  TRANSFER_APPROVED: "Transferencia aprobada",
  TRANSFER_REJECTED: "Transferencia rechazada",
  TRANSFER_EXECUTED: "Transferencia ejecutada",
  TRANSFER_COMPLETED: "Transferencia completada",
  TRANSFER_CANCELLED: "Transferencia cancelada",
  REVEAL: "Revelar secreto",
  COPY: "Copiar secreto",
  SHARE: "Compartir secreto",
  IMAP_SYNC: "Sincronización de correo IMAP",
  IMAP_SYNC_FAILED: "Error de sincronización IMAP",
  IMAP_CONNECTIVITY_TEST: "Prueba de conexión IMAP",
  IMAP_MESSAGE_ERROR: "Mensaje IMAP con error",
  IMAP_MESSAGE_REJECTED: "Mensaje IMAP rechazado",
};

export const MODULE_LABELS: Record<string, string> = {
  inventory: "Inventario y transferencias",
  purchases: "Compras y facturas",
  toner: "Tóner e impresión",
  helpdesk: "Mesa de ayuda",
  maintenance: "Mantenimiento",
  management: "Gestión",
  servicios: "Servicios y suscripciones",
  configuration: "Configuración",
  auth: "Accesos y sesiones",
  system: "Sistema",
  password_vault: "Bóveda de contraseñas",
  imap: "Correo IMAP",
  usuarios: "Usuarios y roles",
};

export const SEVERITY_LABELS: Record<AuditSeverity, string> = {
  INFO: "Informativo",
  LOW: "Bajo",
  MEDIUM: "Medio",
  HIGH: "Alto",
  CRITICAL: "Crítico",
};

export const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  owner: "Propietario",
  auditor: "Auditor",
  tecnico: "Técnico",
  read_only: "Solo lectura",
  system: "Sistema",
  portal: "Portal de soporte",
  email: "Correo electrónico",
  unknown: "Sin rol",
};

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  platform_identity: "Identidad de la plataforma",
  module_settings: "Módulos del sistema",
  ticket_email_settings: "Correos de tickets",
  equipment_types: "Tipos de equipo",
  business_units: "Unidades de negocio",
  suppliers: "Proveedores",
  supplier_contacts: "Contactos de proveedor",
  maintenance_checklists: "Plantillas de mantenimiento",
  maintenance_checklist_items: "Elementos de mantenimiento",
  activity_report_templates: "Plantillas de reportes diarios",
  activity_report_template_items: "Elementos de reportes diarios",
  profiles: "Usuarios",
  "profiles.role": "Rol de usuario",
  ticket_categories: "Categorías de tickets",
  helpdesk_clients: "Clientes de mesa de ayuda",
  accounts: "Cuentas",
  branches: "Sucursales",
  contacts: "Contactos",
  contact_branches: "Contactos por sucursal",
  service_policies: "Pólizas de servicio",
  policy_plans: "Planes de póliza",
  factura_email_destinatarios: "Destinatarios de facturas",
  weekly_summary_settings: "Resumen semanal",
  weekly_summary_recipients: "Destinatarios del resumen semanal",
  monthly_report_settings: "Reporte mensual",
  knowledge_config: "Proveedores de IA",
  audit_config: "Configuración de auditoría",
  audit_log: "Registro de auditoría",
  endpoint_analytics_settings: "Analítica de endpoints",
  subscription_settings: "Configuración de suscripciones",
  subscription_recipients: "Destinatarios de suscripciones",
  subscription_senders: "Remitentes de suscripciones",
  subscription_categories: "Categorías de suscripciones",
  subscription_providers: "Proveedores de suscripciones",
  subscription_notification_rules: "Reglas de notificación de suscripciones",
  subscription_notification_templates: "Plantillas de notificación de suscripciones",
  endpoint_rules: "Reglas de endpoints",
  endpoint_risk_weights: "Pesos de riesgo de endpoints",
  meeting_templates: "Plantillas de minutas",
  locations: "Ubicaciones",
  predefined_responses: "Respuestas predefinidas",
  ticket: "Ticket",
  ticket_portal: "Solicitud del portal",
  purchase: "Compra o factura",
  asset: "Activo",
  asset_transfer: "Transferencia de activo",
  toner_tracking: "Registro de tóner",
  subscription: "Suscripción",
  notification_rule: "Regla de notificación",
  notification_recipient: "Destinatario de notificación",
  notification_sender: "Remitente de notificación",
  notification_template: "Plantilla de notificación",
  settings: "Configuración",
  imap_run: "Ejecución IMAP",
  imap_message: "Mensaje IMAP",
  imap_attachment_rejected: "Adjunto rechazado",
  imap_connectivity: "Prueba de conexión IMAP",
  imap_cursor: "Cursor de correo IMAP",
  sistema: "Sistema",
  system: "Sistema",
};

export const FIELD_LABELS: Record<string, string> = {
  id: "Identificador",
  name: "Nombre",
  nombre: "Nombre",
  full_name: "Nombre completo",
  title: "Título",
  description: "Descripción",
  descripcion: "Descripción",
  email: "Correo electrónico",
  phone: "Teléfono",
  telefono: "Teléfono",
  role: "Rol",
  is_active: "Activo",
  activo: "Activo",
  habilitado: "Habilitado",
  module_key: "Módulo",
  nombre_organizacion: "Nombre de la organización",
  tema_predeterminado: "Tema predeterminado",
  logo_claro: "Logotipo claro",
  logo_oscuro: "Logotipo oscuro",
  frase_institucional: "Frase institucional",
  envio_recepcion: "Correo de recepción",
  envio_respuesta: "Correo de respuesta",
  envio_asignacion: "Correo de asignación",
  envio_asignacion_agente: "Correo de asignación al agente",
  envio_cierre: "Correo de cierre",
  color: "Color",
  keywords: "Palabras clave",
  requires_asset: "Requiere activo",
  notes: "Notas",
  has_global_asset_access: "Acceso global a activos",
  equipment_type_id: "Tipo de equipo",
  business_unit_id: "Unidad de negocio",
  account_id: "Cuenta",
  branch_id: "Sucursal",
  contact_id: "Contacto",
  checklist_id: "Plantilla de mantenimiento",
  position: "Posición",
  category: "Categoría",
  is_required: "Obligatorio",
  clave: "Clave de configuración",
  valor: "Valor",
  tipo: "Tipo",
  retention_days: "Días de retención",
  is_immutable: "Registro inmutable",
  track_reads: "Registrar consultas",
  auto_export_enabled: "Exportación automática",
  auto_export_period: "Periodo de exportación automática",
  alert_email: "Correo de alertas",
  enable_real_time: "Actualización en tiempo real",
  sensitive_fields: "Campos sensibles",
  slack_webhook_url: "Webhook de Slack",
  enabled: "Habilitado",
  receives_weekly: "Recibe resumen semanal",
  receives_monthly: "Recibe reporte mensual",
  sort_order: "Orden",
  start_date: "Fecha de inicio",
  end_date: "Fecha de fin",
  status: "Estado",
  resultado: "Resultado",
  action: "Acción",
  module: "Módulo",
  severity: "Severidad",
  entity_type: "Tipo de registro",
  entity_description: "Descripción",
  change_reason: "Motivo del cambio",
  old_value: "Valor anterior",
  new_value: "Valor nuevo",
  user_role: "Rol de la persona",
  username: "Persona",
  mode: "Modo de ejecución",
  trigger: "Disparador",
  status_code: "Código de estado",
  duration_ms: "Duración (milisegundos)",
  messages_found: "Mensajes encontrados",
  messages_processed: "Mensajes procesados",
  tickets_created: "Tickets creados",
  comments_created: "Comentarios creados",
  skipped: "Mensajes omitidos",
  errors: "Errores",
  attachments_processed: "Adjuntos guardados",
  attachments_downloaded: "Adjuntos descargados",
  attachments_rejected: "Adjuntos rechazados",
  blocked_attachments: "Adjuntos bloqueados",
  blocked_messages: "Mensajes con adjuntos rechazados",
  error_message: "Detalle del error",
  error_stage: "Etapa del error",
  uidvalidity: "Identificador de buzón (UIDVALIDITY)",
  from_uid: "UID inicial",
  to_uid: "UID final",
  uidnext_observed: "Próximo UID observado",
  last_processed_uid: "Último UID procesado",
  is_initialized: "Cursor inicializado",
  consecutive_errors: "Errores consecutivos",
  last_error: "Último error",
  mailbox: "Buzón",
  host: "Servidor",
  port: "Puerto",
  stage: "Etapa",
  success: "Resultado",
  actor: "Responsable",
  target_username: "Usuario afectado",
  old_role: "Rol anterior",
  new_role: "Rol nuevo",
  count: "Cantidad",
  format: "Formato",
  assignee: "Asignado a",
  reason: "Motivo",
  changes: "Cambios",
  files: "Archivos",
  filename: "Archivo",
  file_name: "Archivo",
  file_size: "Tamaño del archivo",
  content_type: "Tipo de contenido",
  message_id: "Identificador del mensaje",
  sender_email: "Correo del remitente",
  subject: "Asunto",
  uid: "UID del mensaje",
  cursor: "Cursor",
  cursor_before: "Cursor antes de la ejecución",
  cursor_after: "Cursor después de la ejecución",
  mode_trigger: "Origen de la ejecución",
  cron: "Ejecución programada",
};

const VALUE_TRANSLATIONS: Record<string, Record<string, string>> = {
  status: {
    ok: "Completada correctamente",
    partial: "Completada con incidencias",
    error: "Con error",
    cold: "En espera de inicialización",
    running: "En curso",
    omitted: "Omitida",
    rejected: "Rechazado",
    success: "Correcta",
    failed: "Con error",
    failure: "Con error",
  },
  resultado: {
    ok: "Correcta",
    error: "Con error",
    exitoso: "Correcta",
    fallido: "Con error",
    omitida: "Omitida",
    rechazado: "Rechazado",
  },
  mode: {
    cold: "Inicio en frío",
    incremental: "Incremental",
    dry_run: "Simulación sin envío",
    since: "Corte histórico desde fecha",
    latest: "Corte histórico de los últimos mensajes",
    uid: "Corte histórico por UID",
    recovery: "Recuperación de buzón",
    cron: "Programada",
    manual: "Manual",
  },
  trigger: {
    cron: "Programación automática",
    manual: "Ejecución manual",
    api: "Invocación directa",
  },
  severity: {
    INFO: "Informativo",
    LOW: "Bajo",
    MEDIUM: "Medio",
    HIGH: "Alto",
    CRITICAL: "Crítico",
  },
};

function humanizeIdentifier(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_.-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

export function labelAction(action: string): string {
  return ACTION_LABELS[action] ?? humanizeIdentifier(action);
}

export function labelModule(module: string): string {
  return MODULE_LABELS[module] ?? humanizeIdentifier(module);
}

export function labelSeverity(severity: string): string {
  return SEVERITY_LABELS[severity as AuditSeverity] ?? humanizeIdentifier(severity);
}

export function labelRole(role: string | null | undefined): string {
  if (!role) return "Sin rol";
  return ROLE_LABELS[role] ?? humanizeIdentifier(role);
}

export function labelEntityType(entityType: string): string {
  return ENTITY_TYPE_LABELS[entityType] ?? humanizeIdentifier(entityType);
}

export function labelField(field: string): string {
  return FIELD_LABELS[field] ?? humanizeIdentifier(field);
}

export function formatAuditValue(field: string | undefined, value: unknown): string {
  if (value === null || value === undefined || value === "") return "Sin valor";

  if (typeof value === "boolean") return value ? "Sí" : "No";

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "***REDACTED***") return "Dato protegido (redactado)";

    if (field && VALUE_TRANSLATIONS[field]?.[trimmed]) {
      return VALUE_TRANSLATIONS[field][trimmed];
    }
    if (field === "role" || field === "old_role" || field === "new_role") {
      return labelRole(trimmed);
    }
    if (field === "severity") return labelSeverity(trimmed);
    if (field === "module") return labelModule(trimmed);
    if (field === "action") return labelAction(trimmed);

    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        return formatAuditValue(field, JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }

  if (Array.isArray(value)) {
    if (value.length === 0) return "Sin elementos";
    if (value.every((item) => typeof item !== "object" || item === null)) {
      return value.map((item) => formatAuditValue(field, item)).join(", ");
    }
    return JSON.stringify(value, null, 2);
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record);
    if (keys.length === 0) return "Sin datos";
    return keys.map((key) => `${labelField(key)}: ${formatAuditValue(key, record[key])}`).join("\n");
  }

  return String(value);
}

export interface AuditChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export function getAuditChanges(entry: AuditLogEntry): AuditChange[] {
  const rawChanges = entry.additional_data?.changes;
  if (Array.isArray(rawChanges) && rawChanges.length > 0) {
    return rawChanges
      .filter(
        (item): item is Record<string, unknown> =>
          typeof item === "object" && item !== null && typeof (item as Record<string, unknown>).field === "string",
      )
      .map((item) => ({
        field: String(item.field),
        oldValue: item.old,
        newValue: item.new,
      }));
  }

  if (entry.field_name && (entry.old_value !== null || entry.new_value !== null)) {
    return [
      {
        field: entry.field_name,
        oldValue: entry.old_value,
        newValue: entry.new_value,
      },
    ];
  }

  return [];
}

export interface ReadableDetail {
  key: string;
  label: string;
  value: string;
}

const HIDDEN_DETAIL_KEYS = new Set(["changes", "entity_ref", "changes_count"]);

export function getReadableDetails(entry: AuditLogEntry): ReadableDetail[] {
  const data = entry.additional_data;
  if (!data || typeof data !== "object") return [];
  return Object.entries(data)
    .filter(([key]) => !HIDDEN_DETAIL_KEYS.has(key))
    .map(([key, value]) => ({
      key,
      label: labelField(key),
      value: formatAuditValue(key, value),
    }));
}

export function describeAuditEntry(entry: AuditLogEntry): string {
  if (entry.entity_description && entry.entity_description.trim()) {
    return entry.entity_description;
  }
  const changes = getAuditChanges(entry);
  if (changes.length > 0) {
    return `${labelAction(entry.action)} ${labelEntityType(entry.entity_type)}: ${changes
      .map((change) => labelField(change.field))
      .join(", ")}`;
  }
  return `${labelAction(entry.action)} en ${labelModule(entry.module)}`;
}

export function isFailureEntry(entry: AuditLogEntry): boolean {
  if (
    entry.action === "LOGIN_FAILED" ||
    entry.action === "IMAP_SYNC_FAILED" ||
    entry.action === "IMAP_MESSAGE_ERROR" ||
    entry.action === "IMAP_MESSAGE_REJECTED" ||
    entry.action === "REJECT"
  ) {
    return true;
  }
  const resultado = entry.additional_data?.resultado;
  if (typeof resultado === "string") {
    const normalizado = resultado.toLowerCase();
    if (["error", "fallido", "failed", "failure", "rechazado", "rechazada"].includes(normalizado)) {
      return true;
    }
  }
  return entry.additional_data?.success === false;
}

export function matchesOutcome(entry: AuditLogEntry, outcome: AuditOutcome): boolean {
  return outcome === "failure" ? isFailureEntry(entry) : !isFailureEntry(entry);
}

export const AUDIT_ACTION_OPTIONS = Object.keys(ACTION_LABELS);
export const AUDIT_MODULE_OPTIONS = Object.keys(MODULE_LABELS);
export const AUDIT_SEVERITY_OPTIONS: AuditSeverity[] = ["INFO", "LOW", "MEDIUM", "HIGH", "CRITICAL"];

export const AUDIT_ENTITY_TYPE_OPTIONS = Object.entries(ENTITY_TYPE_LABELS)
  .map(([value, label]) => ({ value, label }))
  .sort((a, b) => a.label.localeCompare(b.label, "es"));

export function formatImapSchedule(schedule: string | null | undefined): string {
  if (!schedule) return "Sin programación";
  const normalized = schedule.trim().replace(/\s+/g, " ");
  if (normalized === "* * * * *") return "Cada minuto";
  const everyMinutes = normalized.match(/^\*\/(\d+) \* \* \* \*$/);
  if (everyMinutes) return `Cada ${everyMinutes[1]} minutos`;
  if (normalized === "0 * * * *") return "Cada hora";
  if (normalized === "0 0 * * *") return "Todos los días a medianoche";
  return "Programación personalizada";
}

export function formatDuration(durationMs: number | null | undefined): string {
  if (durationMs === null || durationMs === undefined) return "Sin registrar";
  if (durationMs < 1000) return `${durationMs} ms`;
  const seconds = durationMs / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.round(seconds % 60);
  return `${minutes} min ${remainingSeconds} s`;
}

export const IMAP_RUN_STATUS_LABELS: Record<string, string> = {
  running: "En curso",
  ok: "Completada correctamente",
  partial: "Completada con incidencias",
  error: "Con error",
  cold: "En espera de inicialización",
};

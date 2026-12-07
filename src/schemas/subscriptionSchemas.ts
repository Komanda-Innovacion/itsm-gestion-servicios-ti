/**
 * Schemas Zod del módulo de Gestión de Servicios (validación de formularios).
 */
import { z } from "zod";

const fechaOpcional = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida")
  .optional()
  .or(z.literal(""));

export const suscripcionSchema = z
  .object({
    nombre: z.string().min(2, "El nombre del servicio es requerido"),
    categoria_id: z.string().uuid("Selecciona una categoría").optional().or(z.literal("")),
    proveedor_id: z.string().uuid("Selecciona un proveedor").optional().or(z.literal("")),
    descripcion: z.string().optional(),
    url_panel: z.string().url("URL inválida").optional().or(z.literal("")),
    cuenta: z.string().optional(),
    responsable_id: z.string().uuid("Selecciona un responsable").optional().or(z.literal("")),
    business_unit_id: z.string().uuid().optional().or(z.literal("")),
    fecha_contratacion: fechaOpcional,
    fecha_inicio: fechaOpcional,
    fecha_vencimiento: fechaOpcional,
    fecha_proxima_renovacion: fechaOpcional,
    periodicidad: z.enum([
      "mensual",
      "bimestral",
      "trimestral",
      "semestral",
      "anual",
      "bienal",
      "personalizada",
    ]),
    dias_periodicidad: z.coerce
      .number()
      .int("Días inválidos")
      .positive("Días inválidos")
      .optional(),
    importe: z.coerce.number().min(0, "El importe no puede ser negativo"),
    moneda: z.enum(["MXN", "USD", "EUR"], { message: "Selecciona una moneda" }),
    impuestos_pct: z.coerce
      .number()
      .min(0, "Impuestos inválidos")
      .max(100, "Impuestos inválidos")
      .default(0),
    metodo_pago: z.string().optional(),
    proximo_cargo: fechaOpcional,
    renovacion_automatica: z.boolean().default(false),
    periodo_cancelacion_dias: z.coerce
      .number()
      .int("Días inválidos")
      .min(0, "Días inválidos")
      .optional(),
    referencia_contrato: z.string().optional(),
    observaciones: z.string().optional(),
  })
  .refine((v) => v.periodicidad !== "personalizada" || (v.dias_periodicidad ?? 0) > 0, {
    message: "Indica los días de la periodicidad personalizada",
    path: ["dias_periodicidad"],
  });

export type SuscripcionFormValues = z.infer<typeof suscripcionSchema>;

export const pagoSchema = z.object({
  pago_status: z.enum(["pendiente", "realizado", "vencido", "cancelado"]),
  fecha_pago: fechaOpcional,
  importe: z.coerce.number().min(0, "El importe no puede ser negativo"),
  moneda: z.enum(["MXN", "USD", "EUR"]),
  periodo_desde: fechaOpcional,
  periodo_hasta: fechaOpcional,
  metodo_pago: z.string().optional(),
  referencia: z.string().optional(),
  observaciones: z.string().optional(),
});

export type PagoFormValues = z.infer<typeof pagoSchema>;

export const proveedorSchema = z.object({
  nombre: z.string().min(2, "El nombre es requerido"),
  razon_social: z.string().optional(),
  contacto_nombre: z.string().optional(),
  contacto_email: z.string().email("Correo inválido").optional().or(z.literal("")),
  contacto_telefono: z.string().optional(),
  url_panel: z.string().url("URL inválida").optional().or(z.literal("")),
  notas: z.string().optional(),
  activo: z.boolean().default(true),
});

export type ProveedorFormValues = z.infer<typeof proveedorSchema>;

export const categoriaSchema = z.object({
  nombre: z.string().min(2, "El nombre es requerido"),
  descripcion: z.string().optional(),
  activo: z.boolean().default(true),
});

export type CategoriaFormValues = z.infer<typeof categoriaSchema>;

export const reglaSchema = z.object({
  nombre: z.string().min(3, "Indica un nombre de regla"),
  evento: z.enum([
    "suscripcion_creada",
    "proxima_vencer",
    "vencida",
    "renovacion_confirmada",
    "pago_registrado",
    "pago_pendiente",
    "pago_vencido",
    "cancelada",
    "cambio_proveedor",
    "cambio_importe",
    "error_notificacion",
  ]),
  dias_anticipacion: z.coerce.number().int("Días inválidos").min(0, "Días inválidos").optional(),
  categorias: z.array(z.string().uuid()).default([]),
  canales: z.array(z.enum(["email", "slack"])).min(1, "Selecciona al menos un canal"),
  recipients: z.array(z.string().uuid()).default([]),
  activo: z.boolean().default(true),
  prioridad: z.coerce.number().int().min(0).max(999).default(0),
});

export type ReglaFormValues = z.infer<typeof reglaSchema>;

export const destinatarioSchema = z.object({
  nombre: z.string().min(2, "El nombre es requerido"),
  email: z.string().email("Correo inválido"),
  area: z.string().optional(),
  tipos_evento: z.array(z.string()).default([]),
  categorias: z.array(z.string().uuid()).default([]),
  activo: z.boolean().default(true),
});

export type DestinatarioFormValues = z.infer<typeof destinatarioSchema>;

export const remitenteSchema = z.object({
  nombre: z.string().min(2, "El nombre es requerido"),
  direccion: z.string().email("Correo inválido"),
  uso: z.string().min(2, "Indica el uso del remitente"),
  activo: z.boolean().default(true),
});

export type RemitenteFormValues = z.infer<typeof remitenteSchema>;

export const plantillaSchema = z.object({
  evento: z.enum([
    "suscripcion_creada",
    "proxima_vencer",
    "vencida",
    "renovacion_confirmada",
    "pago_registrado",
    "pago_pendiente",
    "pago_vencido",
    "cancelada",
    "cambio_proveedor",
    "cambio_importe",
    "error_notificacion",
  ]),
  canal: z.enum(["email", "slack"]),
  asunto: z.string().optional(),
  titulo: z.string().optional(),
  cuerpo: z.string().min(10, "El cuerpo debe tener al menos 10 caracteres"),
  activo: z.boolean().default(true),
});

export type PlantillaFormValues = z.infer<typeof plantillaSchema>;

export const configSchema = z.object({
  zona_horaria: z.string().min(3, "Zona horaria inválida"),
  canal_email: z.boolean(),
  canal_slack: z.boolean(),
  eventos_activos: z.array(z.string()).default([]),
  default_sender_id: z.string().uuid().optional().or(z.literal("")),
});

export type ConfigFormValues = z.infer<typeof configSchema>;

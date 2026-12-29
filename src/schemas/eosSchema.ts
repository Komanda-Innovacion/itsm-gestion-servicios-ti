import { z } from "zod";

const RE_FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const RE_TRIMESTRE = /^\d{4}-Q[1-4]$/;

export const ESTADOS_ROCK_SCHEMA = [
  "no_iniciado",
  "en_proceso",
  "en_riesgo",
  "completado",
  "cancelado",
] as const;

export const DIRECCIONES_METRICA_SCHEMA = ["mayor_mejor", "menor_mejor"] as const;

export const ESTADOS_ISSUE_SCHEMA = [
  "abierto",
  "en_analisis",
  "en_discusion",
  "en_resolucion",
  "resuelto",
  "descartado",
] as const;

export const PRIORIDADES_ISSUE_SCHEMA = ["baja", "media", "alta", "critica"] as const;

const numeroOpcional = z.preprocess((valor) => {
  if (valor === "" || valor === null || valor === undefined) return null;
  if (typeof valor === "string") {
    const normalizado = valor.trim().replace(",", ".");
    if (normalizado === "") return null;
    const numero = Number(normalizado);
    return Number.isNaN(numero) ? valor : numero;
  }
  return valor;
}, z.number({ invalid_type_error: "Debe ser un número" }).finite("Debe ser un número válido").nullable());

export const vtoEstrategiaMercadoSchema = z.object({
  mercado_objetivo: z.string().trim().max(4000, "Máximo 4000 caracteres"),
  diferenciadores: z
    .array(z.string().trim().max(500, "Máximo 500 caracteres"))
    .length(3, "Debes capturar los 3 diferenciadores"),
  proceso_probado: z.string().trim().max(4000, "Máximo 4000 caracteres"),
  garantia: z.string().trim().max(4000, "Máximo 4000 caracteres"),
});

export const vtoSchema = z.object({
  valores_centrales: z.string().trim().max(8000, "Máximo 8000 caracteres"),
  enfoque_central: z.string().trim().max(4000, "Máximo 4000 caracteres"),
  meta_10_anios: z.string().trim().max(8000, "Máximo 8000 caracteres"),
  estrategia_mercado: vtoEstrategiaMercadoSchema,
  imagen_3_anios: z.string().trim().max(8000, "Máximo 8000 caracteres"),
  plan_1_anio: z.string().trim().max(8000, "Máximo 8000 caracteres"),
  rocks_trimestre: z.string().trim().max(8000, "Máximo 8000 caracteres"),
  issues_lista: z.string().trim().max(8000, "Máximo 8000 caracteres"),
});

export type VtoFormValues = z.infer<typeof vtoSchema>;

export const VTO_VALORES_INICIALES: VtoFormValues = {
  valores_centrales: "",
  enfoque_central: "",
  meta_10_anios: "",
  estrategia_mercado: {
    mercado_objetivo: "",
    diferenciadores: ["", "", ""],
    proceso_probado: "",
    garantia: "",
  },
  imagen_3_anios: "",
  plan_1_anio: "",
  rocks_trimestre: "",
  issues_lista: "",
};

export const rockSchema = z.object({
  titulo: z.string().trim().min(1, "El título es requerido").max(300, "Máximo 300 caracteres"),
  descripcion: z.string().trim().max(4000, "Máximo 4000 caracteres").nullable().optional(),
  owner_id: z.string().min(1, "Selecciona un responsable"),
  fecha_limite: z
    .string()
    .regex(RE_FECHA_ISO, "Selecciona una fecha límite válida")
    .nullable()
    .optional(),
  estado: z.enum(ESTADOS_ROCK_SCHEMA),
  porcentaje_avance: z.coerce
    .number({ invalid_type_error: "Ingresa un porcentaje válido" })
    .int("Debe ser un número entero")
    .min(0, "Mínimo 0")
    .max(100, "Máximo 100"),
});

export type RockFormValues = z.infer<typeof rockSchema>;

export const metricaSchema = z.object({
  nombre: z.string().trim().min(1, "El nombre es requerido").max(200, "Máximo 200 caracteres"),
  descripcion: z.string().trim().max(2000, "Máximo 2000 caracteres").nullable().optional(),
  unidad: z.string().trim().max(40, "Máximo 40 caracteres").nullable().optional(),
  meta: numeroOpcional,
  direccion: z.enum(DIRECCIONES_METRICA_SCHEMA),
  owner_id: z.string().nullable().optional(),
  orden: z.coerce
    .number({ invalid_type_error: "Ingresa un orden válido" })
    .int("Debe ser un número entero")
    .min(0, "Mínimo 0"),
  activo: z.boolean(),
});

export type MetricaFormValues = z.infer<typeof metricaSchema>;

export const issueSchema = z.object({
  titulo: z.string().trim().min(1, "El título es requerido").max(300, "Máximo 300 caracteres"),
  descripcion: z.string().trim().max(4000, "Máximo 4000 caracteres").nullable().optional(),
  prioridad: z.enum(PRIORIDADES_ISSUE_SCHEMA),
  estado: z.enum(ESTADOS_ISSUE_SCHEMA),
  owner_id: z.string().nullable().optional(),
  fecha_identificacion: z
    .string()
    .refine((valor) => valor === "" || RE_FECHA_ISO.test(valor), "Selecciona una fecha válida")
    .nullable()
    .optional(),
  metrica_id: z.string().nullable().optional(),
});

export type IssueFormValues = z.infer<typeof issueSchema>;

export const issueEdicionSchema = z.object({
  titulo: z.string().trim().min(1, "El título es requerido").max(300, "Máximo 300 caracteres"),
  descripcion: z.string().trim().max(4000, "Máximo 4000 caracteres").nullable().optional(),
  prioridad: z.enum(PRIORIDADES_ISSUE_SCHEMA),
  owner_id: z.string().nullable().optional(),
});

export type IssueEdicionFormValues = z.infer<typeof issueEdicionSchema>;

export const resolucionIssueSchema = z.object({
  causa_raiz: z
    .string()
    .trim()
    .min(1, "La causa raíz es requerida")
    .max(4000, "Máximo 4000 caracteres"),
  resolucion: z
    .string()
    .trim()
    .min(1, "La resolución es requerida")
    .max(4000, "Máximo 4000 caracteres"),
});

export type ResolucionIssueFormValues = z.infer<typeof resolucionIssueSchema>;

export const capturaSemanaFilaSchema = z.object({
  metrica_id: z.string().min(1),
  meta: numeroOpcional,
  real: numeroOpcional,
  nota: z.string().max(1000, "Máximo 1000 caracteres").nullable().optional(),
});

export const capturaSemanaSchema = z.object({
  filas: z.array(capturaSemanaFilaSchema),
});

export type CapturaSemanaFila = z.infer<typeof capturaSemanaFilaSchema>;

export const trimestreSchema = z.string().regex(RE_TRIMESTRE, "Formato de trimestre inválido (YYYY-Qn)");

export const semanaInicioSchema = z
  .string()
  .regex(RE_FECHA_ISO, "Formato de fecha inválido (YYYY-MM-DD)")
  .refine((valor) => {
    const [anio, mes, dia] = valor.split("-").map(Number);
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));
    return fecha.getUTCDay() === 1;
  }, "La semana debe ser un lunes en UTC");

export const CALIFICACIONES_PEOPLE_ANALYZER = ["+", "+/-", "-"] as const;

export const asientoSchema = z.object({
  nombre_asiento: z
    .string()
    .trim()
    .min(1, "El nombre del asiento es requerido")
    .max(150, "Máximo 150 caracteres"),
  persona_id: z.string().nullable().optional(),
  reporta_a: z.string().nullable().optional(),
  responsabilidad: z.string().trim().max(2000, "Máximo 2000 caracteres").nullable().optional(),
  orden: z.coerce
    .number({ invalid_type_error: "Ingresa un orden válido" })
    .int("Debe ser un número entero")
    .min(0, "Mínimo 0"),
  activo: z.boolean(),
});

export type AsientoFormValues = z.infer<typeof asientoSchema>;

export const calificacionPeopleAnalyzerSchema = z.object({
  persona_id: z.string().min(1),
  valor_index: z.coerce
    .number({ invalid_type_error: "Índice de valor inválido" })
    .int("Debe ser un número entero")
    .min(0, "Índice inválido"),
  calificacion: z.enum(CALIFICACIONES_PEOPLE_ANALYZER),
});

export type CalificacionPeopleAnalyzerFormValues = z.infer<typeof calificacionPeopleAnalyzerSchema>;

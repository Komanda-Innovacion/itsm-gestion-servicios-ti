import { z } from "zod";

export const acuerdoSchema = z.object({
  titulo: z.string().min(1, "El título es requerido"),
  descripcion: z.string().nullable().optional(),
  responsable_principal: z.string().nullable().optional(),
  guest_responsable: z.string().nullable().optional(),
  area: z.string().nullable().optional(),
  prioridad: z.enum(["baja", "media", "alta", "critica"]).default("media"),
  origen: z.enum(["minuta", "proyecto", "direccion", "proveedor", "help_desk", "compra", "otro"]),
  origen_id: z.string().nullable().optional(),
  fecha_compromiso: z.string().nullable().optional(),
  observaciones: z.string().nullable().optional(),
  proyecto: z.string().nullable().optional(),
  unidad_negocio_id: z.string().nullable().optional(),
  participantes: z.array(z.string()).default([]),
});

export type AcuerdoFormValues = z.infer<typeof acuerdoSchema>;

export const acuerdoComentarioSchema = z.object({
  comentario: z.string().min(1, "El comentario es requerido"),
  tipo: z.enum(["seguimiento", "observacion", "bloqueo", "avance"]).default("seguimiento"),
});

export type AcuerdoComentarioFormValues = z.infer<typeof acuerdoComentarioSchema>;

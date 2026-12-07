import { z } from "zod";

export const portalTicketSchema = z.object({
  asunto: z
    .string()
    .trim()
    .min(5, "El asunto debe tener al menos 5 caracteres")
    .max(200, "El asunto es demasiado largo"),
  descripcion: z
    .string()
    .trim()
    .min(10, "Describe el problema con al menos 10 caracteres")
    .max(10000, "La descripción es demasiado larga"),
  categoria_id: z.string().uuid({ message: "Selecciona una categoría" }).or(z.literal("")),
  sistema_equipo: z.string().trim().max(200).optional().or(z.literal("")),
  activo_id: z.string().trim().optional().or(z.literal("")),
  impact: z.enum(["", "bajo", "medio", "alto", "critico"], {
    errorMap: () => ({ message: "Selecciona el impacto operativo" }),
  }),
  error_mensaje: z.string().trim().max(1000).optional().or(z.literal("")),
  acciones: z.string().trim().max(2000).optional().or(z.literal("")),
});

export type PortalTicketForm = z.infer<typeof portalTicketSchema>;

export const IMPACTO_OPTIONS: { value: PortalTicketForm["impact"]; label: string }[] = [
  { value: "", label: "¿Impacto en tu trabajo?" },
  { value: "bajo", label: "Inconveniente menor (puedo seguir trabajando)" },
  { value: "medio", label: "Afecta parte de mi trabajo" },
  { value: "alto", label: "Impide avanzar en mi trabajo" },
  { value: "critico", label: "Crítico: no puedo trabajar y afecta a más personas" },
];

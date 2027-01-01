import { z } from "zod";

export const meetingMinuteSchema = z.object({
  title: z.string().min(1, "El título es requerido"),
  date: z.string().min(1, "La fecha es requerida"),
  end_time: z.string().nullable().optional(),
  location: z.string().nullable().optional(),
  meeting_url: z.string().url("Debe ser una URL válida").nullable().optional().or(z.literal("")),
  series_id: z.string().nullable().optional(),
  template_id: z.string().nullable().optional(),
  summary: z.string().nullable().optional(),
  decisions: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  next_meeting_date: z.string().nullable().optional(),
  next_meeting_notes: z.string().nullable().optional(),
  status: z.enum(["borrador", "publicada", "firmada"]).default("borrador"),
  meeting_type: z.enum(["external", "l10"]).optional(),
  meeting_scope: z.enum(["external", "internal"]).optional(),
  signed_by: z.string().nullable().optional(),
});

export type MeetingMinuteFormValues = z.infer<typeof meetingMinuteSchema>;

export const meetingAttendeeSchema = z
  .object({
    user_id: z.string().optional(),
    guest_name: z.string().optional(),
    guest_email: z.string().optional(),
    role: z.string().optional(),
    status: z.enum(["presente", "ausente_justificado"]).default("presente"),
  })
  .refine((data) => data.user_id || data.guest_name, {
    message: "Debe seleccionar un usuario o ingresar un nombre de invitado",
  });

export const meetingAgendaItemSchema = z.object({
  title: z.string().min(1, "El título del tema es requerido"),
  description: z.string().optional(),
  sort_order: z.number().int().min(0),
  duration_minutes: z.number().int().positive().nullable().optional(),
});

export const meetingActionItemSchema = z.object({
  description: z.string().min(1, "La descripción de la acción es requerida"),
  assigned_to: z.string().nullable().optional(),
  deadline: z.string().nullable().optional(),
  priority: z.enum(["baja", "media", "alta", "urgente"]).default("media"),
});

export const meetingSeriesSchema = z.object({
  name: z.string().min(1, "El nombre es requerido"),
  description: z.string().nullable().optional(),
  frequency: z
    .enum(["semanal", "quincenal", "mensual", "bimestral", "trimestral"])
    .nullable()
    .optional(),
});

export type MeetingSeriesFormValues = z.infer<typeof meetingSeriesSchema>;

export const meetingTemplateSchema = z.object({
  name: z.string().min(1, "El nombre es requerido"),
  description: z.string().nullable().optional(),
  default_location: z.string().nullable().optional(),
  default_agenda: z
    .array(
      z.object({
        title: z.string(),
        duration_minutes: z.number().int().positive().optional(),
      }),
    )
    .nullable()
    .optional(),
});

export type MeetingTemplateFormValues = z.infer<typeof meetingTemplateSchema>;

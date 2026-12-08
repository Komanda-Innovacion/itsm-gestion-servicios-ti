import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import type { PhoneAttentionResult, PhoneAttentionType, TicketPhoneAttention } from "@/types/helpdesk";
import { ticketHistoryService } from "./ticketHistoryService";
import { notificationService } from "./notificationService";
import { ticketCrudService } from "./ticketCrudService";

export const phoneAttentionSchema = z
  .object({
    title: z.string().trim().min(1, "El asunto es obligatorio").max(255),
    description: z.string().trim().min(1, "El problema reportado es obligatorio"),
    priority: z.enum(["baja", "media", "alta", "critica"]),
    categoryId: z.string().uuid("Selecciona una categoría válida"),
    clientId: z.string().uuid("Selecciona un solicitante válido"),
    assetId: z.string().uuid().nullable(),
    assignedTo: z.string().uuid().nullable(),
    attendedAt: z.string().datetime({ offset: true }),
    startedAt: z.string().datetime({ offset: true }).nullable(),
    endedAt: z.string().datetime({ offset: true }).nullable(),
    durationMinutes: z.number().int().min(0).nullable(),
    receiverId: z.string().uuid("Selecciona el técnico receptor"),
    technicianId: z.string().uuid("Selecciona el técnico responsable"),
    contactPhone: z.string().trim().max(50).nullable(),
    attentionType: z.enum(["support", "consultation", "configuration", "incident", "request", "follow_up"]),
    userReport: z.string().trim().min(1, "El relato del usuario es obligatorio"),
    technicalObservations: z.string().trim().nullable(),
    diagnosis: z.string().trim().nullable(),
    activities: z.string().trim().nullable(),
    solution: z.string().trim().nullable(),
    additionalObservations: z.string().trim().nullable(),
    result: z.enum(["resolved", "partially_resolved", "follow_up"]),
    pendingWork: z.string().trim().nullable(),
  })
  .superRefine((value, context) => {
    if (value.startedAt && value.endedAt && new Date(value.endedAt) < new Date(value.startedAt)) {
      context.addIssue({ code: "custom", path: ["endedAt"], message: "La finalización no puede ser anterior al inicio" });
    }
    if (value.result !== "resolved" && !value.pendingWork) {
      context.addIssue({ code: "custom", path: ["pendingWork"], message: "Indica qué queda pendiente" });
    }
  });

export type PhoneAttentionInput = z.infer<typeof phoneAttentionSchema>;

const isoOrNull = (value: string | null) => value || null;

export const phoneAttentionService = {
  async create(input: PhoneAttentionInput) {
    const values = phoneAttentionSchema.parse(input);
    const { data: ticketId, error } = await (supabase as unknown as {
      rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: string | null; error: Error | null }>;
    }).rpc("create_phone_ticket", {
      p_title: values.title,
      p_description: values.description,
      p_priority: values.priority,
      p_category_id: values.categoryId,
      p_client_id: values.clientId,
      p_asset_id: values.assetId,
      p_assigned_to: values.assignedTo,
      p_attended_at: values.attendedAt,
      p_started_at: isoOrNull(values.startedAt),
      p_ended_at: isoOrNull(values.endedAt),
      p_duration_minutes: values.durationMinutes,
      p_receiver_id: values.receiverId,
      p_technician_id: values.technicianId,
      p_contact_phone: values.contactPhone,
      p_attention_type: values.attentionType,
      p_user_report: values.userReport,
      p_technical_observations: values.technicalObservations,
      p_diagnosis: values.diagnosis,
      p_activities: values.activities,
      p_solution: values.solution,
      p_additional_observations: values.additionalObservations,
      p_result: values.result,
      p_pending_work: values.pendingWork,
    });

    if (error || !ticketId) throw error ?? new Error("No se pudo crear la atención telefónica");

    if (values.result === "resolved") {
      await ticketCrudService.updateTicket(ticketId, { status: "cerrado" }, false);
    }

    const { data: ticket, error: ticketError } = await supabase
      .from("tickets" as never)
      .select("id, ticket_number, title, status, assigned_to, created_by, helpdesk_clients(email, full_name)")
      .eq("id", ticketId)
      .single();
    if (ticketError) throw ticketError;

    const { data: attention, error: attentionError } = await supabase
      .from("ticket_phone_attentions" as never)
      .select("*, receiver:receiver_id(full_name, username), technician:technician_id(full_name, username)")
      .eq("ticket_id", ticketId)
      .single();
    if (attentionError) throw attentionError;

    const ticketRow = ticket as unknown as { id: string; ticket_number: string; title: string; status: string; assigned_to: string | null; created_by: string; helpdesk_clients?: { email?: string; full_name?: string } | null };
    await ticketHistoryService.log({
      ticketId,
      accion: "atencion_telefonica",
      detalle: `Atención telefónica registrada · Resultado: ${values.result}`,
      metadata: { canal: "phone", resultado: values.result, duracion_minutos: values.durationMinutes, atencion_id: (attention as unknown as TicketPhoneAttention).id },
    });

    if (ticketRow.assigned_to) {
      await notificationService.notifyTicketAssigned(ticketId, ticketRow.ticket_number, ticketRow.assigned_to, ticketRow.helpdesk_clients?.email, ticketRow.helpdesk_clients?.full_name, ticketRow.title);
    }

    return { ticket: ticketRow, attention: attention as unknown as TicketPhoneAttention };
  },

  async fetchByTicketId(ticketId: string): Promise<TicketPhoneAttention | null> {
    const { data, error } = await supabase
      .from("ticket_phone_attentions" as never)
      .select("*, receiver:receiver_id(full_name, username), technician:technician_id(full_name, username)")
      .eq("ticket_id", ticketId)
      .maybeSingle();
    if (error) throw error;
    return (data as unknown as TicketPhoneAttention | null) ?? null;
  },
};

export const PHONE_ATTENTION_TYPE_LABELS: Record<PhoneAttentionType, string> = {
  support: "Soporte técnico",
  consultation: "Consulta",
  configuration: "Configuración",
  incident: "Incidencia",
  request: "Solicitud",
  follow_up: "Seguimiento",
};

export const PHONE_ATTENTION_RESULT_LABELS: Record<PhoneAttentionResult, string> = {
  resolved: "Resuelto durante la llamada",
  partially_resolved: "Parcialmente resuelto",
  follow_up: "Requiere seguimiento",
};

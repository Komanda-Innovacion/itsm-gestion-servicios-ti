import { supabase } from "@/integrations/supabase/client";
import { TicketComment } from "@/types/helpdesk";
import { notificationService } from "./notificationService";
import { ticketHistoryService, excerpt } from "./ticketHistoryService";
import { differenceInDays, parseISO } from "date-fns";

// Ventana máxima para auto-reapertura: solo tickets cerrados hace ≤30 días.
// Los más antiguos conservan su comentario pero siguen cerrados.
export const REOPEN_WINDOW_DAYS = 30;

export const ticketCommentService = {
  async fetchTicketComments(ticketId: string) {
    const { data, error } = await supabase
      .from("ticket_comments" as any)
      .select(`
        *,
        profiles(full_name, username, avatar_url)
      `)
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return data as any as TicketComment[];
  },

  async addComment(
    ticketId: string,
    comment: string,
    isInternal: boolean = false,
    attachments?: { filename: string; url: string }[],
  ) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: ticket } = (await supabase
      .from("tickets" as any)
      .select(`
        ticket_number, 
        title,
        status,
        created_by,
        assigned_to,
        closed_at,
        updated_at,
        contact_id,
        sender_email,
        sender_name,
        contacts(email, full_name),
        helpdesk_clients(email, full_name)
      `)
      .eq("id", ticketId)
      .single()) as any;

    // Mismo orden de resolución que en `updateTicket`: contacto B2B, cliente
    // legacy y, por último, el remitente original del correo entrante.
    const recipientEmail =
      ticket?.contacts?.email ||
      ticket?.helpdesk_clients?.email ||
      ticket?.sender_email ||
      null;
    const recipientName =
      ticket?.contacts?.full_name ||
      ticket?.helpdesk_clients?.full_name ||
      ticket?.sender_name ||
      null;

    const { data: profile } = (await supabase
      .from("profiles" as any)
      .select("full_name, username, role")
      .eq("id", user?.id)
      .single()) as any;

    const { data, error } = await supabase
      .from("ticket_comments" as any)
      .insert({
        ticket_id: ticketId,
        user_id: user?.id,
        comment,
        is_internal: isInternal,
      })
      .select()
      .single();

    if (error) throw error;

    await ticketHistoryService.log({
      ticketId,
      accion: "comentario",
      detalle: isInternal
        ? `Nota interna: ${excerpt(comment) ?? ""}`
        : `Comentario: ${excerpt(comment) ?? ""}`,
      commentId: (data as any)?.id ?? null,
      metadata: {
        canal: "web",
        is_internal: isInternal,
        has_attachments: (attachments?.length ?? 0) > 0,
      },
    });

    const needsAssignment =
      !ticket?.assigned_to &&
      user?.id &&
      (profile as any)?.role !== null &&
      ["admin", "tecnico", "owner"].includes((profile as any)?.role ?? "");
    const needsStatusChange =
      needsAssignment && (ticket?.status === "nuevo" || ticket?.status === "sin_asignar");

    // Auto-reapertura: comentario NO interno sobre ticket cerrado hace ≤30 días
    // → vuelve a 'abierto', limpia closed_at y registra accion='reapertura'.
    // Notas internas nunca reabren. Cerrados hace >30 días se quedan cerrados.
    let reopened = false;
    if (!isInternal && ticket?.status === "cerrado") {
      const ref =
        (ticket?.closed_at as string | null) ?? (ticket?.updated_at as string | null) ?? null;
      let daysClosed = 0;
      try {
        daysClosed = ref ? differenceInDays(new Date(), parseISO(ref)) : 0;
      } catch {
        daysClosed = 0;
      }
      if (daysClosed <= REOPEN_WINDOW_DAYS) {
        await supabase
          .from("tickets" as any)
          .update({ status: "abierto", closed_at: null })
          .eq("id", ticketId);

        await ticketHistoryService.log({
          ticketId,
          accion: "reapertura",
          detalle: `Ticket reabierto por comentario de cliente (cerrado → abierto)`,
          campo: "status",
          valorAnterior: "cerrado",
          valorNuevo: "abierto",
          commentId: (data as any)?.id ?? null,
          metadata: { canal: "web", auto: true, days_closed: daysClosed },
        });
        reopened = true;
      }
    }

    if (needsAssignment || needsStatusChange) {
      const updates: any = {};

      if (needsAssignment) {
        updates.assigned_to = user.id;
      }

      if (needsStatusChange) {
        updates.status = "abierto";
      }

      await supabase
        .from("tickets" as any)
        .update(updates)
        .eq("id", ticketId);

      if (needsStatusChange) {
        await ticketHistoryService.log({
          ticketId,
          accion: "estatus",
          detalle: `${ticket?.status ?? "—"} → abierto (automático al comentar)`,
          campo: "status",
          valorAnterior: ticket?.status ?? null,
          valorNuevo: "abierto",
          metadata: { canal: "web", auto: true },
        });
      }
      if (needsAssignment && user?.id) {
        await ticketHistoryService.log({
          ticketId,
          accion: "asignacion",
          detalle: `Auto-asignado a ${profile?.full_name || profile?.username || "un técnico"} al comentar`,
          campo: "assigned_to",
          valorAnterior: null,
          valorNuevo: user.id,
          metadata: { canal: "web", auto: true },
        });
      }

      if (needsAssignment && user?.id) {
        await notificationService.notifyTicketAssigned(
          ticketId,
          ticket.ticket_number,
          user.id,
          recipientEmail,
          recipientName || undefined,
          ticket.title,
          profile?.full_name || profile?.username || "Un técnico",
        );
      }
    }

    // Un ticket creado por correo entrante no tiene `created_by` (nace sin
    // usuario en el sistema), así que exigir `ticket.created_by` dejaba sin
    // correo a los comentarios en todos esos tickets. Solo se omite el aviso
    // cuando el propio autor del ticket (portal) comenta, o si es nota interna.
    const esAutorDelTicket = Boolean(ticket?.created_by && user?.id === ticket.created_by);
    if (!isInternal && !esAutorDelTicket) {
      await notificationService.notifyCommentAdded(
        ticketId,
        ticket.ticket_number,
        ticket.created_by ?? undefined,
        profile?.full_name || profile?.username || "Un usuario",
        recipientEmail,
        recipientName || undefined,
        ticket.title,
        comment,
        attachments,
        user?.id,
      );
    }

    return { ...(data as object), reopened } as unknown as TicketComment & { reopened: boolean };
  },
};

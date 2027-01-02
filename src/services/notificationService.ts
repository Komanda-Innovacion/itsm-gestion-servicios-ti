import { supabase } from "@/integrations/supabase/client";
import {
  CONFIGURACION_CORREOS_TICKET_POR_DEFECTO,
  categoriaDeTipoCorreo,
  estaHabilitadoEnvioCorreo,
  ticketEmailSettingsService,
  type ConfiguracionCorreosTicket,
} from "@/services/ticketEmailSettingsService";

// Emails that should not receive ticket notifications
const EXCLUDED_EMAILS = ["acceso.global@ejemplo.com"];

function shouldSkipEmail(email: string): boolean {
  return EXCLUDED_EMAILS.includes(email.toLowerCase());
}

/**
 * Configuración de correos de tickets (recepción / respuesta / cierre).
 *
 * Owner/admin la controla desde Configuración → Correos de tickets. Aquí se
 * lee con una caché corta para no pegarle una consulta a la base en cada
 * notificación (un alta masiva dispara decenas), y para que un cambio recién
 * hecho surta efecto sin esperar a que caduque la caché.
 *
 * Fail-open: si la lectura falla se usan los valores por defecto (los cuatro
 * envíos habilitados) para no dejar de notificar al cliente. El control
 * autoritativo está en la Edge Function `send-ticket-email`, que consulta la
 * misma tabla antes de enviar.
 */
let cachedEmailSettings: ConfiguracionCorreosTicket | null = null;
let cachedEmailSettingsAt = 0;
const EMAIL_SETTINGS_TTL_MS = 30 * 1000;

export function invalidateTicketEmailSettingsCache(): void {
  cachedEmailSettings = null;
  cachedEmailSettingsAt = 0;
}

async function obtenerConfiguracionCorreosTicket(): Promise<ConfiguracionCorreosTicket> {
  const ahora = Date.now();
  if (cachedEmailSettings && ahora - cachedEmailSettingsAt < EMAIL_SETTINGS_TTL_MS) {
    return cachedEmailSettings;
  }

  try {
    cachedEmailSettings = await ticketEmailSettingsService.obtener();
    cachedEmailSettingsAt = ahora;
    return cachedEmailSettings;
  } catch (error) {
    console.error("Error leyendo la configuración de correos de tickets:", error);
    return { ...CONFIGURACION_CORREOS_TICKET_POR_DEFECTO };
  }
}

/**
 * Convierte el HTML del editor (Tiptap) en texto plano para el cuerpo del push:
 * un aviso del sistema operativo no interpreta etiquetas.
 */
function textoPlano(html: string): string {
  return (
    html
      // Los límites de bloque sí separan palabras; el resto de etiquetas no.
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, " ")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, " ")
      .replace(/\s+([,.;:!?])/g, "$1")
      .trim()
  );
}

async function sendEmail(emailData: any) {
  // Skip email if recipient is in excluded list
  if (emailData.to && shouldSkipEmail(emailData.to)) {
    console.log("Skipping email for excluded recipient:", emailData.to);
    return;
  }

  // Owner/admin puede desactivar cada tipo de correo (recepción, respuesta,
  // cierre) desde Configuración → Correos de tickets. Si la categoría está
  // apagada, no se invoca la función y el ticket sigue su curso normal.
  const categoria = categoriaDeTipoCorreo(emailData.type);
  if (categoria) {
    const configuracion = await obtenerConfiguracionCorreosTicket();
    if (!estaHabilitadoEnvioCorreo(configuracion, categoria)) {
      console.log(
        `Skipping email of type ${emailData.type}: envío de ${categoria} desactivado en Configuración.`,
      );
      return;
    }
  }

  try {
    const { data, error } = await supabase.functions.invoke("send-ticket-email", {
      body: emailData,
    });

    if (error) {
      console.error("Error sending email:", error);
    } else {
      console.log("Email sent successfully:", data);
    }
  } catch (error) {
    console.error("Error invoking email function:", error);
  }
}

/**
 * Envía una notificación push a través de la Edge Function real.
 *
 * Antes se hacía `fetch("/api/push-notifications")`, una ruta que no existe en
 * la app ni en el backend: la petición devolvía el `index.html` (200) y el push
 * nunca salía, sin error visible.
 *
 * Reglas:
 *  - Nunca lanza: un fallo de push no debe tumbar la operación de negocio.
 *  - Sin destinatarios no se invoca la función.
 *  - `success: false` con HTTP 200 (p. ej. el usuario no tiene suscripciones)
 *    se registra como aviso, no como error.
 */
async function sendPushNotification(pushData: {
  userId?: string;
  userIds?: string[];
  title: string;
  body: string;
  data?: Record<string, any>;
}) {
  const userIds = pushData.userIds?.filter(Boolean) ?? [];
  const hasAudience = Boolean(pushData.userId) || userIds.length > 0;
  if (!hasAudience) {
    console.warn("[push] Sin destinatarios; se omite el envío:", pushData.title);
    return;
  }

  const payload = { ...pushData, userIds: pushData.userIds ? userIds : undefined };

  try {
    const { data, error } = await supabase.functions.invoke("send-push-notification", {
      body: payload,
    });

    if (error) {
      console.error("[push] Falló la invocación:", error.message || error);
      return;
    }

    const resultado = data as { sent?: number; total?: number } | null;
    const sent = resultado?.sent ?? 0;
    const total = resultado?.total ?? 0;
    // `total === 0` es normal (usuario sin push activado): no se registra nada.
    if (total > 0 && sent === 0) {
      console.warn(`[push] Falló la entrega a ${total} suscripción(es): ${pushData.title}`);
    }
  } catch (error) {
    console.error("[push] Error inesperado:", error);
  }
}

export const notificationService = {
  async createNotification(
    ticketId: string,
    userId: string,
    type: "status_change" | "comment_added" | "assigned" | "created",
    message: string,
    metadata?: any,
  ) {
    const { error } = await supabase.from("ticket_notifications" as any).insert({
      ticket_id: ticketId,
      user_id: userId,
      type,
      message,
      metadata: metadata || {},
    });

    if (error) {
      console.error("Error creating notification:", error);
    }
  },

  async notifyTicketCreated(
    ticketId: string,
    ticketNumber: string,
    createdBy: string,
    clientEmail: string,
    clientName: string,
    ticketTitle: string,
    options?: { skipEmail?: boolean },
  ) {
    // Notify the creator
    await this.createNotification(
      ticketId,
      createdBy,
      "created",
      "Tu ticket ha sido creado exitosamente",
      { ticket_number: ticketNumber },
    );

    // Get admin list (with error handling)
    let admins: any[] = [];
    try {
      const { data: adminData, error: adminError } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', 'admin');
      if (adminError) throw adminError;
      admins = adminData ?? [];
    } catch (err) {
      console.error('Failed to fetch admins:', err);
    }

    // 1️⃣ Send push to admins (if any) and email to client (if not skipped) in parallel
    const pushPromise = admins.length > 0
      ? sendPushNotification({
          userIds: admins.map((a) => a.id),
          title: `🆕 Nuevo ticket: ${ticketNumber}`,
          body: ticketTitle,
          data: { ticketId, ticketNumber },
        })
      : Promise.resolve(); // Resolve immediately if no admins

    const emailPromise = options?.skipEmail
      ? Promise.resolve()
      : sendEmail({
          type: "ticket_created",
          to: clientEmail,
          clientName: clientName,
          ticketNumber: ticketNumber,
          ticketTitle: ticketTitle,
          ticketId: ticketId,
        });

    await Promise.allSettled([pushPromise, emailPromise]);
  },

  async notifyTicketAssigned(
    ticketId: string,
    ticketNumber: string,
    assignedTo: string,
    clientEmail?: string,
    clientName?: string,
    ticketTitle?: string,
    assignedToName?: string,
  ) {
    // La notificación in-app de asignación la crea el flujo automático
    // (triggers `trg_ticket_assignment_notify_*` + Edge Function
    // `notify-ticket-assignment`) con título, mensaje y enlace directo.
    // Aquí solo se conservan push y correo al cliente para no duplicar la
    // campana de la Topbar.

    // Send push notification to assigned user and email to client in parallel
    const pushPromise = sendPushNotification({
      userId: assignedTo,
      title: `🎫 Ticket asignado: ${ticketNumber}`,
      body: ticketTitle || "Se te ha asignado un nuevo ticket",
      data: { ticketId, ticketNumber },
    });

    // El correo al cliente depende solo de que exista un destinatario y un
    // título: el nombre del contacto y el del técnico son opcionales (la
    // plantilla ya muestra un saludo genérico y "Soporte técnico" si faltan).
    const emailPromise =
      clientEmail && ticketTitle
        ? sendEmail({
            type: "ticket_assigned",
            to: clientEmail,
            clientName: clientName || "",
            ticketNumber: ticketNumber,
            ticketTitle: ticketTitle,
            ticketId: ticketId,
            assignedTo: assignedToName || "Un técnico",
            assignedToUserId: assignedTo,
          })
        : Promise.resolve();

    await Promise.allSettled([pushPromise, emailPromise]);
  },

  async notifyStatusChange(
    ticketId: string,
    ticketNumber: string,
    userId: string,
    newStatus: string,
    clientEmail: string | undefined,
    clientName: string | undefined,
    ticketTitle: string,
    assignedToUserId?: string,
    actorUserId?: string,
  ) {
    await this.createNotification(
      ticketId,
      userId,
      "status_change",
      `El estado del ticket ha cambiado a: ${newStatus}`,
      { ticket_number: ticketNumber, new_status: newStatus },
    );

    // Send push notification to assigned user (independiente de que el ticket tenga correo de cliente)
    // and email to client in parallel.
    const tasks: Promise<unknown>[] = [];
    if (assignedToUserId) {
      const statusLabels: Record<string, string> = {
        abierto: "Abierto",
        en_proceso: "En Proceso",
        pendiente: "Pendiente",
        resuelto: "Resuelto",
        cerrado: "Cerrado",
      };
      tasks.push(
        sendPushNotification({
          userId: assignedToUserId,
          title: `Ticket: ${statusLabels[newStatus] || newStatus}`,
          body: ticketTitle,
          data: { ticketId, ticketNumber, type: "ticket_status_changed", status: newStatus },
        }),
      );
    }
    if (clientEmail) {
      const esCierre = newStatus === "cerrado";
      tasks.push(
        sendEmail({
          type: esCierre ? "ticket_closed" : "status_changed",
          to: clientEmail,
          clientName: clientName || "",
          ticketNumber: ticketNumber,
          ticketTitle: ticketTitle,
          ticketId: ticketId,
          actorUserId,
          ...(esCierre ? { closingComment: "" } : { newStatus }),
        }),
      );
    }
    await Promise.allSettled(tasks);
  },

  async notifyCommentAdded(
    ticketId: string,
    ticketNumber: string,
    userId: string | undefined,
    commenterName: string,
    clientEmail: string | undefined,
    clientName: string | undefined,
    ticketTitle: string,
    commentText: string,
    attachments?: { filename: string; url: string }[],
    commenterUserId?: string,
  ) {
    // En tickets creados por correo no hay autor-usuario en el sistema
    // (`created_by` es null): el correo al contacto sale igual, sin notificación
    // ni push para un usuario inexistente.
    if (userId) {
      await this.createNotification(
        ticketId,
        userId,
        "comment_added",
        `${commenterName} ha añadido un comentario`,
        { ticket_number: ticketNumber, commenter: commenterName },
      );
    }

    // Push al autor del ticket y email en paralelo
    const tasks: Promise<unknown>[] = [];
    const resumen = textoPlano(commentText).slice(0, 120);
    if (userId) {
      tasks.push(sendPushNotification({
        userId,
        title: `💬 Nuevo comentario: ${ticketNumber}`,
        body: resumen ? `${commenterName}: ${resumen}` : `${commenterName} comentó el ticket`,
        data: { ticketId, ticketNumber, type: "ticket_comment_added" },
      }));
    }
    if (clientEmail) {
      tasks.push(sendEmail({
        type: "comment_added",
        to: clientEmail,
        clientName: clientName || "",
        ticketNumber: ticketNumber,
        ticketTitle: ticketTitle,
        ticketId: ticketId,
        commenterName: commenterName,
        actorUserId: commenterUserId,
        message: commentText,
        attachments: attachments,
      }));
    }
    await Promise.allSettled(tasks);
  },

  async notifyTicketClosed(
    ticketId: string,
    ticketNumber: string,
    clientEmail: string | undefined,
    clientName: string | undefined,
    ticketTitle: string,
    closingComment: string,
    attachments?: { filename: string; url: string }[],
    recipientUserId?: string,
  ) {
    // Get current user to create notification
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Only create notification if we have a valid user
    if (user?.id) {
      await this.createNotification(
        ticketId,
        user.id,
        "status_change",
        "El ticket ha sido cerrado",
        { ticket_number: ticketNumber, new_status: "cerrado" },
      );
    }

    // Send push and email in parallel
    const tasks: Promise<unknown>[] = [];
    // Push al autor del ticket (si se conoce), aunque no haya correo de cliente.
    // Si es quien cierra el ticket, no se le avisa de su propia acción.
    if (recipientUserId && recipientUserId !== user?.id) {
      tasks.push(sendPushNotification({
        userId: recipientUserId,
        title: `✅ Ticket cerrado: ${ticketNumber}`,
        body: ticketTitle,
        data: { ticketId, ticketNumber, type: "ticket_closed" },
      }));
    }
    if (clientEmail) {
      tasks.push(sendEmail({
        type: "ticket_closed",
        to: clientEmail,
        clientName: clientName || "",
        ticketNumber: ticketNumber,
        ticketTitle: ticketTitle,
        ticketId: ticketId,
        closingComment: closingComment,
        attachments: attachments,
        actorUserId: user?.id,
      }));
    }
    await Promise.allSettled(tasks);
  },

  // ============================================================
  // Transferencias de activos
  // ============================================================

  async notifyAdmins(title: string, body: string, data?: Record<string, any>) {
    const { data: admins } = await supabase.from("profiles").select("id").eq("role", "admin");

    if (admins && admins.length > 0) {
      await sendPushNotification({
        userIds: admins.map((a) => a.id),
        title,
        body,
        data,
      });
    }
  },

  async notifyTransferRequested(transfer: any, requesterName: string) {
    await this.notifyAdmins(
      `🔄 Nueva transferencia: ${transfer.transfer_number}`,
      `${transfer.asset_description} · ${transfer.from_business_unit_name} → ${transfer.to_business_unit_name}`,
      {
        type: "transfer_requested",
        transferId: transfer.id,
        transferNumber: transfer.transfer_number,
      },
    );
    await sendEmail({
      type: "transfer_notification",
      subject: `[TI] Nueva transferencia ${transfer.transfer_number} requiere aprobación`,
      transferNumber: transfer.transfer_number,
      assetDescription: transfer.asset_description,
      route: `${transfer.from_business_unit_name} → ${transfer.to_business_unit_name}`,
      urgency: transfer.urgency_level,
      requester: requesterName,
    });
  },

  async notifyTransferApproved(transfer: any, approverName: string, isComplete: boolean) {
    const title = isComplete
      ? `✅ Transferencia aprobada: ${transfer.transfer_number}`
      : `👍 Aprobación parcial: ${transfer.transfer_number}`;
    await this.notifyAdmins(title, `${approverName} aprobó · ${transfer.asset_description}`, {
      type: "transfer_approved",
      transferId: transfer.id,
      transferNumber: transfer.transfer_number,
    });
    await sendEmail({
      type: "transfer_notification",
      subject: `[TI] ${isComplete ? "Aprobada" : "Aprobación parcial"} ${transfer.transfer_number}`,
      transferNumber: transfer.transfer_number,
      assetDescription: transfer.asset_description,
      approver: approverName,
    });
  },

  async notifyTransferRejected(transfer: any, approverName: string, reason: string) {
    await this.notifyAdmins(
      `⛔ Transferencia rechazada: ${transfer.transfer_number}`,
      `${approverName}: ${reason}`,
      {
        type: "transfer_rejected",
        transferId: transfer.id,
        transferNumber: transfer.transfer_number,
      },
    );
    await sendEmail({
      type: "transfer_notification",
      subject: `[TI] Rechazada ${transfer.transfer_number}`,
      transferNumber: transfer.transfer_number,
      assetDescription: transfer.asset_description,
      reason,
    });
  },

  async notifyTransferExecuted(transfer: any, executorName: string) {
    await this.notifyAdmins(
      `🚚 Transferencia en tránsito: ${transfer.transfer_number}`,
      `${transfer.asset_description} moviéndose a ${transfer.to_business_unit_name}`,
      {
        type: "transfer_executed",
        transferId: transfer.id,
        transferNumber: transfer.transfer_number,
      },
    );
  },

  async notifyTransferCompleted(transfer: any, receiverName: string) {
    await this.notifyAdmins(
      `🎉 Transferencia completada: ${transfer.transfer_number}`,
      `${transfer.asset_description} recibido en ${transfer.to_business_unit_name}`,
      {
        type: "transfer_completed",
        transferId: transfer.id,
        transferNumber: transfer.transfer_number,
      },
    );
    await sendEmail({
      type: "transfer_notification",
      subject: `[TI] Completada ${transfer.transfer_number}`,
      transferNumber: transfer.transfer_number,
      assetDescription: transfer.asset_description,
      receiver: receiverName,
    });
  },

  async notifyTransferCancelled(transfer: any, userName: string, reason: string) {
    await this.notifyAdmins(
      `🚫 Transferencia cancelada: ${transfer.transfer_number}`,
      `${userName}: ${reason}`,
      {
        type: "transfer_cancelled",
        transferId: transfer.id,
        transferNumber: transfer.transfer_number,
      },
    );
  },
};

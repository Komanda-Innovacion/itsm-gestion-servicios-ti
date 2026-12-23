import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import {
  publicSiteUrl,
  renderCommentAddedEmail,
  renderStatusChangedEmail,
  renderTicketAssignedEmail,
  renderTicketClosedEmail,
  renderTicketCreatedEmail,
} from "../_shared/ticket-email.ts";
import { leerNombreOrganizacion } from "../_shared/organizacion.ts";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface AttachmentInfo {
  filename: string;
  url: string;
}

interface EmailRequest {
  type: "ticket_created" | "comment_added" | "status_changed" | "ticket_assigned" | "ticket_closed";
  to: string;
  clientName: string;
  ticketNumber: string;
  ticketTitle: string;
  ticketId: string;
  message?: string;
  newStatus?: string;
  commenterName?: string;
  assignedTo?: string;
  closingComment?: string;
  attachments?: AttachmentInfo[];
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Sin esta comprobación la función era un relay abierto: cualquiera con la
  // URL podía enviar correos arbitrarios con la cuenta de Resend de la empresa.
  const autorizacion = await autorizarLlamada(req);
  if (!autorizacion.autorizado) {
    console.warn(`[send-ticket-email] Rechazado: rol=${autorizacion.rol ?? "sin token"}`);
    return respuestaNoAutorizado(corsHeaders);
  }

  try {
    const emailData: EmailRequest = await req.json();
    // No se registra el destinatario ni el cuerpo (datos personales del cliente).
    console.log("Procesando correo:", emailData.type, "ticket", emailData.ticketNumber);

    let subject = "";
    let html = "";

    // Nombre de la organización configurado en la plataforma. Se lee aquí
    // (servidor) y no lo manda el cliente: así todos los correos —
    // incluidos los que dispara el webhook de recepción — salen con el
    // nombre vigente, sin que el frontend tenga que passerselo.
    const organizacion = await leerNombreOrganizacion();

    // Todas las plantillas viven en _shared/ticket-email.ts (mismo look que la
    // confirmación de correo entrante). Los enlaces apuntan al Portal de
    // Sistemas: la vista de personal (/helpdesk/tickets/:id) no es accesible
    // para los clientes.
    switch (emailData.type) {
      case "ticket_created":
        subject = `Ticket ${emailData.ticketNumber} creado | ${emailData.ticketTitle}`;
        html = renderTicketCreatedEmail({
          clientName: emailData.clientName,
          ticketNumber: emailData.ticketNumber,
          ticketId: emailData.ticketId,
          ticketTitle: emailData.ticketTitle,
          organizacion,
        });
        break;

      case "comment_added":
        subject = `Nuevo comentario en ticket ${emailData.ticketNumber}`;
        html = renderCommentAddedEmail({
          clientName: emailData.clientName,
          ticketNumber: emailData.ticketNumber,
          ticketId: emailData.ticketId,
          ticketTitle: emailData.ticketTitle,
          commenterName: emailData.commenterName,
          message: emailData.message || "Ver el comentario completo en el ticket.",
          attachments: emailData.attachments,
          organizacion,
        });
        break;

      case "status_changed":
        subject = `Cambio de estado en ticket ${emailData.ticketNumber}`;
        html = renderStatusChangedEmail({
          clientName: emailData.clientName,
          ticketNumber: emailData.ticketNumber,
          ticketId: emailData.ticketId,
          ticketTitle: emailData.ticketTitle,
          newStatus: emailData.newStatus,
          organizacion,
        });
        break;

      case "ticket_assigned":
        subject = `Ticket ${emailData.ticketNumber} asignado | ${emailData.assignedTo || "Soporte técnico"}`;
        html = renderTicketAssignedEmail({
          clientName: emailData.clientName,
          ticketNumber: emailData.ticketNumber,
          ticketId: emailData.ticketId,
          ticketTitle: emailData.ticketTitle,
          assignedTo: emailData.assignedTo,
          organizacion,
        });
        break;

      case "ticket_closed": {
        // La encuesta vive en el sitio oficial (PUBLIC_SITE_URL, con fallback
        // a https://itsm.komanda.mx); antes estaba fijada a un dominio placeholder.
        const surveyUrl = `${publicSiteUrl()}/encuesta?ticket=${emailData.ticketId}&number=${encodeURIComponent(emailData.ticketNumber)}`;
        subject = `Ticket ${emailData.ticketNumber} cerrado | ${emailData.ticketTitle}`;
        html = renderTicketClosedEmail({
          clientName: emailData.clientName,
          ticketNumber: emailData.ticketNumber,
          ticketId: emailData.ticketId,
          ticketTitle: emailData.ticketTitle,
          closingComment: emailData.closingComment,
          attachments: emailData.attachments,
          surveyUrl,
          organizacion,
        });
        break;
      }
    }

    // Adjuntos reales: Resend descarga cada `path` (URL pública Cloudinary o
    // Supabase). Tope 40MB por email; lo que exceda queda solo como links en
    // el HTML (comportamiento anterior). Un adjunto fallido no bloquea el envío.
    const MAX_ATTACH_BYTES = 40 * 1024 * 1024;
    const resendAttachments: { filename: string; path: string }[] = [];
    let attachBytes = 0;
    for (const att of emailData.attachments || []) {
      try {
        if (!att?.url || !att?.filename) continue;
        const head = await fetch(att.url, { method: "HEAD" });
        const size = Number(head.headers.get("content-length") || "0");
        if (!head.ok || (size > 0 && attachBytes + size > MAX_ATTACH_BYTES)) continue;
        resendAttachments.push({ filename: att.filename, path: att.url });
        attachBytes += size;
      } catch {
        continue;
      }
    }

    const emailResponse = await resend.emails.send({
      from: `Soporte Komanda <${Deno.env.get("FROM_EMAIL") || "soporte@komanda.mx"}>`,
      to: [emailData.to],
      subject: subject,
      html: html,
      // Reply-To apunta a la dirección de Resend Inbound: cuando el cliente
      // responda, la respuesta vuelve al pipeline de receive-ticket-email y se
      // hila al ticket (threading por TCK- en el asunto). El From visible
      // sigue siendo soporte@komanda.mx.
      reply_to: Deno.env.get("REPLY_TO_EMAIL") || "soporte@inbound.komanda.mx",
      ...(resendAttachments.length > 0 ? { attachments: resendAttachments } : {}),
    });

    console.log("Email sent successfully:", emailResponse);

    return new Response(JSON.stringify(emailResponse), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        ...corsHeaders,
      },
    });
  } catch (error: any) {
    console.error("Error in send-ticket-email function:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);

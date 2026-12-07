import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { Resend } from "https://esm.sh/resend@2.0.0";

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL") || "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "",
  { auth: { autoRefreshToken: false, persistSession: false } },
);

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface MeetingData {
  id: string;
  title: string;
  date: string;
  end_time: string | null;
  location: string | null;
  meeting_url: string | null;
  summary: string | null;
  decisions: string | null;
  notes: string | null;
  next_meeting_date: string | null;
  next_meeting_notes: string | null;
  status: string;
  signed_by: string | null;
  creator: { id: string; full_name: string | null } | null;
  signer: { id: string; full_name: string | null } | null;
  attendees: {
    profile: { id: string; full_name: string | null } | null;
    guest_name: string | null;
    guest_email: string | null;
    status: string;
    role: string | null;
  }[];
  agenda_items: {
    title: string;
    description: string | null;
    sort_order: number;
    duration_minutes: number | null;
  }[];
  action_items: {
    description: string;
    priority: string;
    status: string;
    deadline: string | null;
    assignee: { id: string; full_name: string | null } | null;
    guest_assigned_to: string | null;
  }[];
}

interface Recipient {
  user_id?: string;
  guest_name?: string | null;
  full_name: string | null;
  email: string | null;
}

interface EmailRequest {
  meeting: MeetingData;
  recipients: Recipient[];
}

const TIMEZONE = "America/Mazatlan";

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleString("es-MX", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateShort(dateStr: string | null): string {
  if (!dateStr) return "No definida";
  const d = new Date(dateStr);
  return d.toLocaleString("es-MX", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Genera un enlace para agregar el evento a Google Calendar
 */
function generateGoogleCalendarUrl(
  title: string,
  startDate: string,
  notes: string | null,
  location: string | null,
): string {
  const d = new Date(startDate);

  // Formato YYYYMMDDTHHMMSSZ (ISO 8601 sin separadores)
  const fmt = (date: Date) => date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  const startStr = fmt(d);

  // Duración predeterminada de 1 hora si no tenemos end_time
  const endDate = new Date(d.getTime() + 60 * 60 * 1000);
  const endStr = fmt(endDate);

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Próxima Reunión: ${title}`,
    dates: `${startStr}/${endStr}`,
    details: notes || "",
    location: location || "",
    ctz: TIMEZONE,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Genera un data URI .ics para agregar el evento a Apple Calendar / iPhone / Outlook
 */
function generateIcsDataUri(
  title: string,
  startDate: string,
  notes: string | null,
  location: string | null,
): string {
  const d = new Date(startDate);

  // Formato: YYYYMMDDTHHMMSS
  const fmtIcs = (date: Date) => {
    const pad = (n: number) => n.toString().padStart(2, "0");
    return (
      `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
      `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
    );
  };

  const startStr = fmtIcs(d);
  const endDate = new Date(d.getTime() + 60 * 60 * 1000);
  const endStr = fmtIcs(endDate);

  const escapedTitle = title.replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const escapedNotes = (notes || "").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const escapedLocation = (location || "").replace(/,/g, "\\,").replace(/\n/g, "\\n");

  const icsContent = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Grupo Horizonte//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `DTSTART:${startStr}`,
    `DTEND:${endStr}`,
    `SUMMARY:${escapedTitle}`,
    `DESCRIPTION:${escapedNotes}`,
    `LOCATION:${escapedLocation}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return `data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`;
}

const priorityColors: Record<string, string> = {
  baja: "#6b7280",
  media: "#2563eb",
  alta: "#d97706",
  urgente: "#dc2626",
};

const statusLabels: Record<string, string> = {
  pendiente: "Pendiente",
  en_progreso: "En Progreso",
  completada: "Completada",
  cancelada: "Cancelada",
};

function renderActionItems(items: MeetingData["action_items"]): string {
  if (!items || items.length === 0) return "";

  const rows = items
    .map(
      (item) => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${item.description}</td>
        <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${
          item.assignee?.full_name || item.guest_assigned_to || "—"
        }</td>
        <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">
          <span style="color: ${priorityColors[item.priority] || "#6b7280"}; font-weight: bold;">
            ${item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}
          </span>
        </td>
        <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${
          item.deadline
            ? new Date(item.deadline).toLocaleDateString("es-MX", { timeZone: TIMEZONE })
            : "—"
        }</td>
        <td style="padding: 10px; border-bottom: 1px solid #e5e7eb;">${
          statusLabels[item.status] || item.status
        }</td>
      </tr>
    `,
    )
    .join("");

  return `
    <h2 style="color: #1f2937; margin-top: 30px;">📋 Plan de Acción</h2>
    <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
      <thead>
        <tr style="background-color: #f3f4f6;">
          <th style="padding: 10px; text-align: left; border-bottom: 2px solid #e5e7eb;">Tarea</th>
          <th style="padding: 10px; text-align: left; border-bottom: 2px solid #e5e7eb;">Responsable</th>
          <th style="padding: 10px; text-align: left; border-bottom: 2px solid #e5e7eb;">Prioridad</th>
          <th style="padding: 10px; text-align: left; border-bottom: 2px solid #e5e7eb;">Fecha Límite</th>
          <th style="padding: 10px; text-align: left; border-bottom: 2px solid #e5e7eb;">Estado</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  `;
}

function renderAttendees(attendees: MeetingData["attendees"]): string {
  if (!attendees || attendees.length === 0) return "";

  const present = attendees.filter((a) => a.status === "presente");
  const absent = attendees.filter((a) => a.status === "ausente_justificado");

  let html = '<h2 style="color: #1f2937; margin-top: 30px;">👥 Asistencia</h2>';

  if (present.length > 0) {
    html += "<p><strong>Asistentes:</strong></p><ul>";
    present.forEach((a) => {
      const name = a.profile?.full_name || a.guest_name || "—";
      html += `<li>${name}${a.role ? ` (${a.role})` : ""}${a.guest_name && !a.profile ? " <em>(Invitado)</em>" : ""}</li>`;
    });
    html += "</ul>";
  }

  if (absent.length > 0) {
    html += "<p><strong>Ausencias justificadas:</strong></p><ul>";
    absent.forEach((a) => {
      const name = a.profile?.full_name || a.guest_name || "—";
      html += `<li>${name}${a.guest_name && !a.profile ? " <em>(Invitado)</em>" : ""}</li>`;
    });
    html += "</ul>";
  }

  return html;
}

function stripLeadingNumber(text: string): string {
  return text.replace(/^\s*\d+\s*[.)\-:]\s*/, "").trim();
}

function renderAgenda(items: MeetingData["agenda_items"]): string {
  if (!items || items.length === 0) return "";

  const list = items
    .map(
      (item, i) => `
      <li style="margin-bottom: 12px;">
        <div style="font-weight: bold; font-size: 14px;">${i + 1}. ${stripLeadingNumber(item.title)}</div>
        ${item.description ? `<div style="color: #4b5563; font-size: 13px; margin-top: 2px;">${item.description}</div>` : ""}
        ${item.duration_minutes ? `<div style="color: #9ca3af; font-size: 12px; margin-top: 2px;">⏱ ${item.duration_minutes} min</div>` : ""}
      </li>
    `,
    )
    .join("");

  return `
    <h2 style="color: #1f2937; margin-top: 30px;">📋 Agenda</h2>
    <ol style="padding-left: 20px; margin: 0;">
      ${list}
    </ol>
  `;
}

function renderDiscussion(summary: string | null, decisions: string | null): string {
  let html = "";

  if (summary) {
    html += `
      <h2 style="color: #1f2937; margin-top: 30px;">💬 Resumen de la Discusión</h2>
      <div style="background-color: #f9fafb; padding: 15px; border-radius: 8px; border-left: 4px solid #2563eb;">
        ${summary}
      </div>
    `;
  }

  if (decisions) {
    html += `
      <h2 style="color: #1f2937; margin-top: 30px;">✅ Decisiones Tomadas</h2>
      <div style="background-color: #ecfdf5; padding: 15px; border-radius: 8px; border-left: 4px solid #10b981;">
        ${decisions}
      </div>
    `;
  }

  return html;
}

const handler = async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { meeting, recipients }: EmailRequest = await req.json();

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #1e40af, #3b82f6); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
            .header h1 { margin: 0; font-size: 24px; }
            .header p { margin: 5px 0 0; opacity: 0.9; }
            .content { background-color: #ffffff; padding: 30px; border: 1px solid #e5e7eb; border-top: none; }
            .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 20px 0; }
            .meta-item { background-color: #f9fafb; padding: 12px; border-radius: 6px; }
            .meta-item strong { display: block; font-size: 12px; color: #6b7280; text-transform: uppercase; }
            .meta-item span { font-size: 14px; }
            .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
            .next-meeting { background-color: #fef3c7; padding: 15px; border-radius: 8px; border-left: 4px solid #f59e0b; margin-top: 30px; }
            .status-badge { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; background-color: #dbeafe; color: #1e40af; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>${meeting.title}</h1>
              <p>Grupo Horizonte - Minuta de Reunión</p>
            </div>
            <div class="content">
              <p>Hola,</p>
              <p>Te compartimos la minuta de la reunión <strong>${meeting.title}</strong>.</p>

              <div class="meta-grid">
                <div class="meta-item">
                  <strong>Fecha y hora de inicio</strong>
                  <span>${formatDate(meeting.date)}</span>
                </div>
                <div class="meta-item">
                  <strong>Estado</strong>
                  <span class="status-badge">${meeting.status === "borrador" ? "Borrador" : meeting.status === "publicada" ? "Publicada" : "Firmada"}</span>
                  ${meeting.status === "firmada" && meeting.signer ? `<br><span style="font-size: 12px; color: #6b7280; margin-top: 4px; display: block;">Firmada por: ${meeting.signer.full_name || "—"}</span>` : ""}
                </div>
                <div class="meta-item">
                  <strong>Lugar / Medio</strong>
                  <span>${meeting.location || "No especificado"}</span>
                </div>
                ${
                  meeting.end_time
                    ? `
                <div class="meta-item">
                  <strong>Fecha y hora de fin</strong>
                  <span>${formatDate(meeting.end_time)}</span>
                </div>
                `
                    : ""
                }
              </div>

              ${renderAttendees(meeting.attendees)}
              ${renderAgenda(meeting.agenda_items)}
              ${renderDiscussion(meeting.summary, meeting.decisions)}
              ${renderActionItems(meeting.action_items)}

              ${
                meeting.next_meeting_date
                  ? (() => {
                      const gcalUrl = generateGoogleCalendarUrl(
                        meeting.title,
                        meeting.next_meeting_date,
                        meeting.next_meeting_notes,
                        meeting.location,
                      );
                      const icsUrl = generateIcsDataUri(
                        meeting.title,
                        meeting.next_meeting_date,
                        meeting.next_meeting_notes,
                        meeting.location,
                      );
                      return `
                <div class="next-meeting">
                  <strong>📅 Próxima Reunión:</strong><br>
                  <span>${formatDateShort(meeting.next_meeting_date)}</span>
                  ${
                    meeting.next_meeting_notes
                      ? `<br><br><strong>Notas:</strong> ${meeting.next_meeting_notes}`
                      : ""
                  }
                  <br><br>
                  <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                    <a href="${gcalUrl}" target="_blank" style="display: inline-flex; align-items: center; gap: 6px; background-color: #1a73e8; color: white; text-decoration: none; padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 600;">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink: 0;">
                        <path d="M22 10.5V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9.5" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        <polyline points="16 2 22 8 16 8" fill="white" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
                        <line x1="8" y1="12" x2="16" y2="12" stroke="white" stroke-width="2" stroke-linecap="round"/>
                        <line x1="12" y1="8" x2="12" y2="16" stroke="white" stroke-width="2" stroke-linecap="round"/>
                      </svg>
                      Agregar a Google Calendar
                    </a>
                    <a href="${icsUrl}" style="display: inline-flex; align-items: center; gap: 6px; background-color: #1c1c1e; color: white; text-decoration: none; padding: 8px 16px; border-radius: 6px; font-size: 13px; font-weight: 600;">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style="flex-shrink: 0;">
                        <rect x="3" y="4" width="18" height="18" rx="2" stroke="white" stroke-width="2" fill="none"/>
                        <line x1="3" y1="10" x2="21" y2="10" stroke="white" stroke-width="2"/>
                        <line x1="8" y1="2" x2="8" y2="6" stroke="white" stroke-width="2" stroke-linecap="round"/>
                        <line x1="16" y1="2" x2="16" y2="6" stroke="white" stroke-width="2" stroke-linecap="round"/>
                      </svg>
                      Agregar a Apple Calendar
                    </a>
                  </div>
                </div>
              `;
                    })()
                  : ""
              }

              ${
                meeting.notes
                  ? `
                <h2 style="color: #1f2937; margin-top: 30px;">📝 Notas Adicionales</h2>
                <p>${meeting.notes}</p>
              `
                  : ""
              }

              <p style="color: #6b7280; font-size: 13px; margin-top: 20px;">
                Este correo contiene la información completa de la minuta. No es necesario acceder al sistema para consultarla.
              </p>
              <p style="color: #6b7280; font-size: 13px;">
                Este es un correo automático generado desde el sistema de Gestión TI de Grupo Horizonte.
              </p>
            </div>
            <div class="footer">
              <p>Grupo Horizonte - Sistema de Gestión TI</p>
            </div>
          </div>
        </body>
      </html>
    `;

    const fromEmail = Deno.env.get("FROM_EMAIL") || "soporte@grupohorizonte.mx";

    for (const recipient of recipients) {
      let email = recipient.email;

      if (!email && recipient.user_id) {
        try {
          const { data: userData } = await supabaseAdmin.auth.admin.getUserById(recipient.user_id);
          email = userData?.user?.email || null;
        } catch (err) {
          console.error(`Failed to fetch email for user ${recipient.user_id}:`, err);
        }
      }

      if (!email) {
        console.warn(
          `Skipping recipient ${recipient.full_name || recipient.guest_name || "unknown"} — no email found`,
        );
        continue;
      }

      const emailResponse = await resend.emails.send({
        from: `Gestión TI Grupo Horizonte <${fromEmail}>`,
        to: [email],
        subject: `Minuta: ${meeting.title}`,
        html: html,
      });

      console.log(`Email sent to ${email}:`, emailResponse);
    }

    return new Response(
      JSON.stringify({ success: true, sent: recipients.filter((r) => r.email).length }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  } catch (error: any) {
    console.error("Error in send-meeting-email function:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
};

serve(handler);

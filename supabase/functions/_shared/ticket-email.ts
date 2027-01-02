// Plantillas compartidas de los correos de tickets del ITSM:
// recepción por correo, creación en el Portal, comentarios, cambio de estado,
// asignación y cierre.
//
// Compatibilidad (Gmail / Outlook / Apple Mail):
// - Maquetación con <table role="presentation"> y estilos inline; nada depende
//   de CSS externo. El bloque <style> solo aporta la media query móvil.
// - Botones <a> dentro de <td bgcolor> (Outlook ignora border-radius: cuadrado).
// - Sin imágenes externas obligatorias: nada se rompe si el cliente las bloquea.
//
// El módulo no toca Deno.* a nivel de módulo (la lectura de variables de
// entorno es perezosa) para poder previsualizar las plantillas con Node.

import { nombreOrganizacion } from "./organizacion.ts";

// ---------------------------------------------------------------------------
// Entorno y rutas
// ---------------------------------------------------------------------------

type EnvLike = { env?: { get(name: string): string | undefined } };

function readEnv(name: string): string | undefined {
  try {
    const deno = (globalThis as unknown as { Deno?: EnvLike }).Deno;
    return deno?.env?.get(name);
  } catch {
    return undefined;
  }
}

const DEFAULT_SITE_URL = "https://itsm.komanda.mx";

/** Base pública del sitio (sin barra final). */
export function publicSiteUrl(): string {
  const raw = readEnv("PUBLIC_SITE_URL")?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  return raw.replace(/\/+$/, "");
}

export function portalUrl(): string {
  return `${publicSiteUrl()}/portal`;
}

export function portalTicketUrl(ticketId: string): string {
  return `${portalUrl()}/solicitud/${encodeURIComponent(ticketId)}`;
}

export function supportEmail(): string {
  return readEnv("FROM_EMAIL")?.trim() || "soporte@komanda.mx";
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const FONT = "Arial,Helvetica,sans-serif";

/** Escape de texto para contenido y atributos HTML. */
export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function shortDate(value?: string | null, timezone?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  // Usar la zona horaria centralizada por defecto, o la pasada como parámetro
  const tz = timezone ?? "America/Mazatlan";
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: tz,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace("T", " ");
  }
}

/**
 * Saneo mínimo del HTML de comentarios (editor Tiptap): elimina etiquetas
 * ejecutables, manejadores on* y URLs javascript:, y limita el ancho de las
 * imágenes para que no rompan el layout. No pretende ser un sanitizador
 * completo: el contenido lo escriben técnicos desde la app autenticada.
 */
export function sanitizeCommentHtml(html: string): string {
  const safe = String(html ?? "")
    .replace(
      /<\s*(script|style|iframe|object|embed|link|meta|form|input|button)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      "",
    )
    .replace(
      /<\s*\/?\s*(script|style|iframe|object|embed|link|meta|form|input|button)\b[^>]*>/gi,
      "",
    )
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(/<img\b[^>]*>/gi, (tag) => {
      if (/\sstyle\s*=/i.test(tag)) {
        return tag.replace(
          /\sstyle\s*=\s*(["'])([\s\S]*?)\1/i,
          (_m, quote: string, css: string) =>
            ` style=${quote}${String(css).replace(/\s*;?\s*$/, "")};max-width:100%;height:auto;${quote}`,
        );
      }
      return tag.replace(/\s*(\/?)>$/, ' style="max-width:100%;height:auto;"$1>');
    });
  return safe.trim();
}

// ---------------------------------------------------------------------------
// Tokens de diseño
// ---------------------------------------------------------------------------

export interface ChipTone {
  bg: string;
  color: string;
  border: string;
}

export const TONES: Record<"blue" | "emerald" | "amber" | "red" | "slate" | "cyan", ChipTone> = {
  blue: { bg: "#EEF2FF", color: "#4F46E5", border: "#C7D2FE" },
  emerald: { bg: "#ecfdf5", color: "#047857", border: "#a7f3d0" },
  amber: { bg: "#fffbeb", color: "#b45309", border: "#fde68a" },
  red: { bg: "#fef2f2", color: "#b91c1c", border: "#fecaca" },
  slate: { bg: "#f1f5f9", color: "#475569", border: "#e2e8f0" },
  cyan: { bg: "#ecfeff", color: "#0e7490", border: "#a5f3fc" },
};

export const ACCENT = {
  blue: "#4F46E5",
  emerald: "#059669",
} as const;

// ---------------------------------------------------------------------------
// Chips de prioridad y estado
// ---------------------------------------------------------------------------

const PRIORITY_META: Record<string, { label: string; tone: ChipTone }> = {
  alta: { label: "Prioridad alta", tone: TONES.red },
  alto: { label: "Prioridad alta", tone: TONES.red },
  urgente: { label: "Urgente", tone: TONES.red },
  media: { label: "Prioridad media", tone: TONES.amber },
  medio: { label: "Prioridad media", tone: TONES.amber },
  normal: { label: "Prioridad media", tone: TONES.amber },
  baja: { label: "Prioridad baja", tone: TONES.slate },
  bajo: { label: "Prioridad baja", tone: TONES.slate },
};

export function priorityLabel(priority?: string | null): string {
  const key = String(priority ?? "")
    .trim()
    .toLowerCase();
  const meta = PRIORITY_META[key];
  if (meta) return meta.label.replace(/^Prioridad /, "");
  if (!key) return "";
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function chip(label: string, tone: ChipTone = TONES.slate): string {
  return `<span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${tone.bg};border:1px solid ${tone.border};color:${tone.color};font-family:${FONT};font-size:12px;line-height:1.4;font-weight:700;white-space:nowrap;">${esc(label)}</span>`;
}

export function priorityChip(priority?: string | null): string {
  const key = String(priority ?? "")
    .trim()
    .toLowerCase();
  const meta = PRIORITY_META[key];
  if (meta) return chip(meta.label, meta.tone);
  if (!key) return "";
  return chip(`Prioridad ${key}`, TONES.slate);
}

const STATUS_META: Record<string, { label: string; tone: ChipTone }> = {
  sin_asignar: { label: "Sin asignar", tone: TONES.slate },
  nuevo: { label: "Nuevo", tone: TONES.blue },
  abierto: { label: "Abierto", tone: TONES.cyan },
  en_proceso: { label: "En proceso", tone: TONES.cyan },
  pendiente: { label: "Pendiente", tone: TONES.amber },
  resuelto: { label: "Resuelto", tone: TONES.emerald },
  cerrado: { label: "Cerrado", tone: TONES.emerald },
};

export function statusLabel(status?: string | null): string {
  const key = String(status ?? "")
    .trim()
    .toLowerCase();
  if (!key) return "Actualizado";
  const meta = STATUS_META[key];
  if (meta) return meta.label;
  return key.charAt(0).toUpperCase() + key.slice(1);
}

export function statusChip(status?: string | null): string {
  const key = String(status ?? "")
    .trim()
    .toLowerCase();
  const meta = STATUS_META[key];
  return chip(statusLabel(status), meta?.tone ?? TONES.slate);
}

// ---------------------------------------------------------------------------
// Bloques reutilizables
// ---------------------------------------------------------------------------

export function greeting(name?: string | null): string {
  const clean = String(name ?? "").trim();
  return `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:1.6;color:#334155;">Hola${clean ? ` ${esc(clean)}` : ""},</p>`;
}

/** Párrafo con contenido ya escapado o HTML controlado (strong, a). */
export function paragraph(html: string, muted = false): string {
  return `<p style="margin:0 0 14px 0;font-family:${FONT};font-size:15px;line-height:1.6;color:${muted ? "#64748b" : "#334155"};">${html}</p>`;
}

export function sectionTitle(text: string): string {
  return `<div style="margin:26px 0 12px 0;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;color:#64748b;">${esc(text)}</div>`;
}

/** Número de ticket en grande + chip contextual a la derecha. */
export function heroTicket(ticketNumber: string, rightChip = ""): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;border-collapse:collapse;">
    <tr>
      <td valign="middle" style="padding:0;">
        <div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#475569;margin:0 0 4px 0;">Número de ticket</div>
        <div class="ticket-hero" style="font-family:${FONT};font-size:28px;line-height:1.2;font-weight:700;color:#0f172a;letter-spacing:0.5px;">${esc(ticketNumber)}</div>
      </td>
      ${
        rightChip
          ? `<td class="ticket-col" align="right" valign="middle" style="padding:0 0 0 12px;white-space:nowrap;">${rightChip}</td>`
          : ""
      }
    </tr>
  </table>`;
}

export interface InfoRow {
  label: string;
  /** HTML ya controlado: usar `esc()` para texto plano o un chip. */
  value: string;
}

export function infoCard(rows: InfoRow[]): string {
  const visible = rows.filter((row) => String(row.value ?? "").trim() !== "");
  if (!visible.length) return "";
  const body = visible
    .map((row, index) => {
      const last = index === visible.length - 1;
      return `<tr>
        <td width="112" valign="top" style="padding:9px 12px 9px 0;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:#64748b;${last ? "" : "border-bottom:1px solid #eef2f7;"}">${esc(row.label)}</td>
        <td valign="top" style="padding:9px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:#1e293b;${last ? "" : "border-bottom:1px solid #eef2f7;"}">${row.value}</td>
      </tr>`;
    })
    .join("");
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${body}</table>
      </td>
    </tr>
  </table>`;
}

export interface CalloutOptions {
  title?: string;
  tone?: "blue" | "emerald";
}

/** Caja con borde lateral: comentario (azul) o resolución (esmeralda). */
export function calloutBlock(html: string, options: CalloutOptions = {}): string {
  const safe = sanitizeCommentHtml(html);
  if (!safe) return "";
  const emerald = options.tone === "emerald";
  const bg = emerald ? "#ecfdf5" : "#EEF2FF";
  const border = emerald ? "#059669" : "#4F46E5";
  const titleColor = emerald ? "#047857" : "#4F46E5";
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td style="background-color:${bg};border-left:4px solid ${border};border-radius:0 10px 10px 0;padding:16px 20px;">
        ${
          options.title
            ? `<div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:${titleColor};margin:0 0 8px 0;">${esc(options.title)}</div>`
            : ""
        }
        <div style="font-family:${FONT};font-size:14px;line-height:1.6;color:#1e293b;word-break:break-word;">${safe}</div>
      </td>
    </tr>
  </table>`;
}

export interface EmailAttachment {
  filename: string;
  url: string;
}

export function attachmentsBlock(attachments?: EmailAttachment[]): string {
  const list = (attachments ?? []).filter((att) => att?.url && att?.filename);
  if (!list.length) return "";
  const items = list
    .map(
      (att) =>
        `<tr><td style="padding:5px 0;font-family:${FONT};font-size:14px;line-height:1.4;"><a href="${esc(att.url)}" style="color:#4F46E5;text-decoration:none;font-weight:600;">📎 ${esc(att.filename)}</a></td></tr>`,
    )
    .join("");
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:16px 20px;">
        <div style="font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:#475569;margin:0 0 6px 0;">Archivos adjuntos</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${items}</table>
      </td>
    </tr>
  </table>`;
}

/** Pasos siguientes (recepción/creación): revisión → asignación → contacto. */
export function nextSteps(): string {
  const steps = [
    { title: "Revisión", desc: "Nuestro equipo revisa y clasifica tu solicitud." },
    { title: "Asignación", desc: "Un técnico especialista toma el ticket." },
    { title: "Contacto", desc: "Te escribimos por este correo con avances o preguntas." },
  ];
  const rows = steps
    .map(
      (step, index) => `<tr>
        <td width="34" valign="top" style="padding:0 0 12px 0;">
          <div style="width:24px;height:24px;line-height:24px;border-radius:12px;background-color:#EEF2FF;color:#4F46E5;font-family:${FONT};font-size:12px;font-weight:700;text-align:center;">${index + 1}</div>
        </td>
        <td valign="top" style="padding:0 0 12px 4px;font-family:${FONT};font-size:14px;line-height:1.55;color:#334155;">
          <strong style="color:#0f172a;">${esc(step.title)}</strong> — ${esc(step.desc)}
        </td>
      </tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;border-collapse:collapse;">${rows}</table>`;
}

/** Botón "bulletproof" (texto + padding; sin imágenes ni VML). */
export function ctaButton(href: string, label: string, bg: string = ACCENT.blue): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 0 0;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:0;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
          <tr>
            <td align="center" bgcolor="${bg}" style="background-color:${bg};border-radius:8px;">
              <a href="${esc(href)}" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:15px;font-weight:700;line-height:1.2;color:#ffffff;text-decoration:none;border-radius:8px;">${esc(label)}</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`;
}

/** Enlace secundario al Portal (sin competir con el botón primario). */
export function portalLink(label: string = "Ir al Portal de Sistemas"): string {
  return `<div style="text-align:center;margin:14px 0 0 0;font-family:${FONT};font-size:13px;line-height:1.5;"><a href="${esc(portalUrl())}" style="color:#4F46E5;text-decoration:underline;">${esc(label)}</a></div>`;
}

/** CTA primario único al detalle del ticket en el Portal. */
export function portalCtas(
  ticketId: string,
  primaryLabel: string = "Ver mi ticket en el Portal",
): string {
  return `<div style="margin:24px 0 6px 0;">${ctaButton(portalTicketUrl(ticketId), primaryLabel)}</div>`;
}

export function surveyBlock(surveyUrl: string): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td align="center" style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:22px 20px;">
        <div style="font-family:${FONT};font-size:16px;font-weight:700;color:#92400e;margin:0 0 4px 0;">¿Cómo fue tu experiencia?</div>
        <div style="font-size:18px;letter-spacing:2px;color:#f59e0b;margin:0 0 6px 0;">★★★★★</div>
        <p style="margin:0 0 14px 0;font-family:${FONT};font-size:13px;line-height:1.5;color:#92400e;">Tu opinión nos ayuda a mejorar el servicio.</p>
        ${ctaButton(surveyUrl, "Calificar atención", "#d97706")}
      </td>
    </tr>
  </table>`;
}

/** Pie común: marca, contacto, nota de respuesta. */
export function footer(organizacion?: string | null): string {
  const contact = supportEmail();
  const marca = nombreOrganizacion(organizacion);
  return `
  <tr>
    <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;border-radius:0 0 12px 12px;padding:20px 32px;text-align:center;font-family:${FONT};">
      <p style="margin:0 0 6px 0;font-size:12px;line-height:1.5;color:#64748b;"><strong style="color:#475569;">${esc(marca)}</strong> · Sistema de Soporte</p>
      <p style="margin:0 0 6px 0;font-size:12px;line-height:1.5;color:#64748b;">¿Dudas? Escríbenos a <a href="mailto:${esc(contact)}" style="color:#4F46E5;text-decoration:none;">${esc(contact)}</a></p>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">Puedes responder este correo directamente para agregar información o adjuntos a tu ticket.</p>
    </td>
  </tr>`;
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------

export interface TicketEmailOptions {
  preheader: string;
  accent?: string;
  title: string;
  body: string;
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

export function ticketEmailDocument(options: TicketEmailOptions): string {
  const marca = nombreOrganizacion(options.organizacion);
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(options.title)}</title>
<style>
@media only screen and (max-width:480px){
  .ticket-content{padding:24px 18px !important;}
  .ticket-title{font-size:22px !important;}
  .ticket-hero{font-size:24px !important;}
  .ticket-col{display:block !important;width:100% !important;text-align:left !important;padding:10px 0 0 0 !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:#eef1f6;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px;">${esc(options.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#eef1f6;border-collapse:collapse;">
  <tr>
    <td align="center" style="padding:24px 12px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;border-collapse:collapse;">
        <tr>
          <td bgcolor="#ffffff" style="background-color:#ffffff;border-bottom:1px solid #e2e8f0;border-radius:12px 12px 0 0;padding:28px 32px 22px 32px;">
            <div style="font-family:${FONT};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#4F46E5;">${esc(marca)} · Soporte</div>
            <h1 class="ticket-title" style="margin:8px 0 0 0;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:600;color:#0F172A;">${esc(options.title)}</h1>
          </td>
        </tr>
        <tr>
          <td class="ticket-content" style="background-color:#ffffff;padding:32px;font-family:${FONT};font-size:15px;line-height:1.6;color:#334155;">
            <div style="margin:0 0 18px 0;font-family:${FONT};font-size:11px;line-height:1.4;color:#94a3b8;text-align:center;">-- Por favor responda sobre esta línea --</div>
            ${options.body}
          </td>
        </tr>
        ${footer(options.organizacion)}
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Plantillas completas
// ---------------------------------------------------------------------------

export interface TicketReceivedInput {
  clientName?: string | null;
  ticketNumber: string;
  ticketId: string;
  subject: string;
  categoryName?: string | null;
  priority?: string | null;
  receivedAt?: string | null;
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

/** Confirmación de ticket creado por correo entrante ("Ticket Recibido"). */
export function renderTicketReceivedEmail(input: TicketReceivedInput): string {
  const category = String(input.categoryName ?? "").trim() || "Por clasificar";
  const received = shortDate(input.receivedAt);
  const priorityText = priorityLabel(input.priority);
  const priorityChipHtml = priorityChip(input.priority);
  const body = [
    greeting(input.clientName),
    paragraph(
      `Hemos recibido tu solicitud y generamos el ticket <strong style="color:#0f172a;">${esc(input.ticketNumber)}</strong>. Conserva este número para dar seguimiento.`,
    ),
    heroTicket(input.ticketNumber, priorityChipHtml),
    infoCard([
      { label: "Asunto", value: esc(input.subject) },
      { label: "Categoría", value: esc(category) },
      { label: "Prioridad", value: priorityChipHtml || "" },
      { label: "Estado", value: statusChip("nuevo") },
      { label: "Recibido", value: esc(received) },
    ]),
    sectionTitle("¿Qué sigue?"),
    nextSteps(),
    paragraph(
      "Nuestro equipo revisará y clasificará tu solicitud. Luego será asignado a un técnico especialista quien te contactará por este mismo correo con avances o preguntas.",
    ),
    portalCtas(input.ticketId),
  ]
    .filter(Boolean)
    .join("\n");

  return ticketEmailDocument({
    preheader: `Recibimos tu solicitud · Ticket ${input.ticketNumber}`,
    title: `Ticket ${input.ticketNumber} recibido | ${input.subject}`,
    body,
    accent: ACCENT.blue,
    organizacion: input.organizacion,
  });
}

export interface TicketCreatedInput {
  clientName?: string | null;
  ticketNumber: string;
  ticketId: string;
  ticketTitle: string;
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

/** Confirmación de ticket creado desde el Portal de Sistemas. */
export function renderTicketCreatedEmail(input: TicketCreatedInput): string {
  const ticketNumberHtml =
    `<span style="font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace;font-size:15px;font-weight:600;letter-spacing:0.3px;color:#0F172A;">#${esc(input.ticketNumber)}</span>`;
  const body = [
    greeting(input.clientName),
    paragraph("Tu ticket fue creado exitosamente en el Sistema de Soporte."),
    infoCard([
      { label: "Ticket", value: `${ticketNumberHtml} ${statusChip("nuevo")}` },
      { label: "Asunto", value: esc(input.ticketTitle) },
    ]),
    sectionTitle("¿Qué sigue?"),
    nextSteps(),
    paragraph("Recibirás notificaciones por correo cuando haya actualizaciones en tu ticket."),
    portalCtas(input.ticketId),
  ]
    .filter(Boolean)
    .join("\n");

  return ticketEmailDocument({
    preheader: `Tu ticket ${input.ticketNumber} fue creado`,
    title: "Tu solicitud ha sido registrada",
    body,
    accent: ACCENT.blue,
    organizacion: input.organizacion,
  });
}

export interface CommentAddedInput {
  clientName?: string | null;
  ticketNumber: string;
  ticketId: string;
  ticketTitle: string;
  commenterName?: string | null;
  message?: string | null;
  attachments?: EmailAttachment[];
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

export function renderCommentAddedEmail(input: CommentAddedInput): string {
  const commenter = String(input.commenterName ?? "").trim();
  const body = [
    greeting(input.clientName),
    paragraph(
      `${commenter ? `<strong style="color:#0f172a;">${esc(commenter)}</strong> añadió` : "Se añadió"} un comentario a tu ticket:`,
    ),
    infoCard([
      { label: "Ticket", value: esc(input.ticketNumber) },
      { label: "Título", value: esc(input.ticketTitle) },
    ]),
    calloutBlock(input.message ?? "", {
      title: commenter ? `Comentario de ${commenter}` : "Comentario",
    }),
    attachmentsBlock(input.attachments),
    portalCtas(input.ticketId, "Ver ticket completo"),
  ]
    .filter(Boolean)
    .join("\n");

  return ticketEmailDocument({
    preheader: `${commenter || "El equipo"} comentó tu ticket ${input.ticketNumber}`,
    title: "Nuevo comentario",
    body,
    organizacion: input.organizacion,
  });
}

export interface StatusChangedInput {
  clientName?: string | null;
  ticketNumber: string;
  ticketId: string;
  ticketTitle: string;
  newStatus?: string | null;
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

export function renderStatusChangedEmail(input: StatusChangedInput): string {
  const newStatus = String(input.newStatus ?? "").trim();
  const isClosed = newStatus.toLowerCase() === "cerrado";
  const statusLabelText = statusLabel(input.newStatus);
  const statusChipHtml = statusChip(input.newStatus);

  const body = [
    greeting(input.clientName),
    paragraph("El estado de tu ticket fue actualizado:"),
    heroTicket(input.ticketNumber, statusChipHtml),
    infoCard([{ label: "Título", value: esc(input.ticketTitle) }]),
    paragraph(
      isClosed
        ? "Tu ticket fue cerrado. Si necesitas más ayuda, puedes crear una nueva solicitud desde el Portal o responder a este correo para solicitar seguimiento."
        : `El estado actual es: ${statusLabelText}. Puedes consultar el detalle y las actualizaciones en el Portal de Sistemas.`,
    ),
    portalCtas(input.ticketId, "Ver ticket"),
  ]
    .filter(Boolean)
    .join("\n");

  return ticketEmailDocument({
    preheader: `Tu ticket ${input.ticketNumber} está ${statusLabelText.toLowerCase()}`,
    title: isClosed ? "Ticket cerrado" : "Actualización de estado",
    body,
    accent: isClosed ? ACCENT.emerald : ACCENT.blue,
    organizacion: input.organizacion,
  });
}

export interface TicketAssignedInput {
  clientName?: string | null;
  ticketNumber: string;
  ticketId: string;
  ticketTitle: string;
  assignedTo?: string | null;
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

export function renderTicketAssignedEmail(input: TicketAssignedInput): string {
  const assignedName = String(input.assignedTo ?? "").trim();
  const body = [
    greeting(input.clientName),
    paragraph("Tu ticket fue asignado a un técnico de soporte."),
    heroTicket(input.ticketNumber, chip("Asignado", TONES.emerald)),
    infoCard([
      { label: "Título", value: esc(input.ticketTitle) },
      { label: "Asignado a", value: esc(assignedName || "Un técnico especialista") },
    ]),
    paragraph(
      "El técnico revisará tu solicitud y te contactará por este correo con avances o preguntas.",
    ),
    portalCtas(input.ticketId, "Ver ticket en el Portal"),
  ]
    .filter(Boolean)
    .join("\n");

  return ticketEmailDocument({
    preheader: `Tu ticket ${input.ticketNumber} fue asignado`,
    accent: ACCENT.emerald,
    title: `Ticket ${input.ticketNumber} asignado | ${assignedName || "Soporte técnico"}`,
    body,
    organizacion: input.organizacion,
  });
}

export interface TicketClosedInput {
  clientName?: string | null;
  ticketNumber: string;
  ticketId: string;
  ticketTitle: string;
  closingComment?: string | null;
  attachments?: EmailAttachment[];
  surveyUrl: string;
  closedAt?: string | null;
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

export function renderTicketClosedEmail(input: TicketClosedInput): string {
  // Usar la zona horaria centralizada definida en src/config/timezone.ts
  const closed = shortDate(input.closedAt);
  const body = [
    greeting(input.clientName),
    paragraph("Tu ticket fue cerrado."),
    heroTicket(input.ticketNumber, statusChip("cerrado")),
    infoCard([
      { label: "Título", value: esc(input.ticketTitle) },
      { label: "Cerrado", value: esc(closed) },
    ]),
    // Mostrar el comentario de cierre como resumen de la solución aplicada
    calloutBlock(input.closingComment ?? "", {
      title: "Solución aplicada",
      tone: "emerald",
    }),
    attachmentsBlock(input.attachments),
    // Encuesta solo como acción secundaria respecto a la información principal del cierre
    surveyBlock(input.surveyUrl),
    portalLink("Ir al Portal de Sistemas"),
    // Instrucción visible para informar si el problema persiste
    paragraph(
      "Si el problema continúa, puedes responder a este correo para agregar información al ticket o crear una nueva solicitud desde el Portal.",
      true,
    ),
  ]
    .filter(Boolean)
    .join("\n");

  return ticketEmailDocument({
    preheader: `Tu ticket ${input.ticketNumber} fue cerrado`,
    title: `Ticket ${input.ticketNumber} cerrado | ${esc(input.ticketTitle)}`,
    body,
    accent: ACCENT.emerald,
    organizacion: input.organizacion,
  });
}

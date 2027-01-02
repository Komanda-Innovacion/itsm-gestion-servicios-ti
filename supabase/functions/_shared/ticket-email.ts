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

/** URL de la app interna de Komanda para abrir el detalle de un ticket. */
export function agentTicketUrl(ticketId: string, appUrl?: string | null): string {
  const base = (appUrl ?? readEnv("APP_URL") ?? "https://komanda.mx").trim().replace(/\/+$/, "");
  return `${base || "https://komanda.mx"}/helpdesk/tickets/${encodeURIComponent(ticketId)}`;
}

export function supportEmail(): string {
  return readEnv("FROM_EMAIL")?.trim() || "soporte@komanda.mx";
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

const FONT = "Arial,Helvetica,sans-serif";
const MONO_FONT =
  "ui-monospace,SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace";

/** Escape de texto para contenido y atributos HTML. */
export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Normaliza el título del ticket: quita prefijos de reenvío/respuesta
 * (`Re:`, `Fwd:`, `Fw:`) y convierte MAYÚSCULAS sostenidas a formato oración
 * ("FORMA DE PAGO" → "Forma de pago") sin tocar títulos ya capitalizados.
 */
export function normalizeTicketTitle(value?: string | null): string {
  let clean = String(value ?? "").trim();
  if (!clean) return "";
  clean = clean.replace(/^(?:\s*(?:re|fwd|fw)\s*:\s*)+/i, "").trim();
  if (!clean) return "";
  const hasLowercase = /[a-záéíóúñü]/.test(clean);
  const hasUppercase = /[A-ZÁÉÍÓÚÑÜ]/.test(clean);
  if (hasUppercase && !hasLowercase) {
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  }
  return clean;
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

/** Badge semántico verde suave (Asignado / Resuelto). */
const GREEN_BADGE: ChipTone = {
  bg: "#ECFDF5",
  color: "#059669",
  border: "#A7F3D0",
};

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

function renderInfoRows(rows: InfoRow[]): string {
  return rows
    .filter((row) => String(row.value ?? "").trim() !== "")
    .map((row, index, visible) => {
      const last = index === visible.length - 1;
      return `<tr>
        <td width="128" valign="top" style="padding:9px 12px 9px 0;font-family:${FONT};font-size:12px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:#64748b;${last ? "" : "border-bottom:1px solid #eef2f7;"}">${esc(row.label)}</td>
        <td valign="top" style="padding:9px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:#1e293b;${last ? "" : "border-bottom:1px solid #eef2f7;"}">${row.value}</td>
      </tr>`;
    })
    .join("");
}

export function infoCard(rows: InfoRow[]): string {
  const body = renderInfoRows(rows);
  if (!body) return "";
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:10px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${body}</table>
      </td>
    </tr>
  </table>`;
}

export interface TicketSummaryCardOptions {
  ticketNumber: string;
  badge?: string;
  rows?: InfoRow[];
}

/**
 * Tarjeta de resumen común para todos los correos de tickets:
 * fila superior con #TCK-XXXXXX (monoespaciada) + badge de estado,
 * y debajo las filas de detalle sin repetir datos.
 */
export function ticketSummaryCard(options: TicketSummaryCardOptions): string {
  const body = renderInfoRows(options.rows ?? []);
  const hasRows = body !== "";
  const ticketRow = `<tr>
    <td colspan="2" style="padding:0 0 12px 0;${hasRows ? "border-bottom:1px solid #E2E8F0;" : ""}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
        <tr>
          <td class="ticket-col" valign="middle" style="padding:0;">
            <span style="font-family:${MONO_FONT};font-size:16px;font-weight:600;letter-spacing:0.3px;color:#0F172A;">#${esc(options.ticketNumber)}</span>
          </td>
          ${
            options.badge
              ? `<td class="ticket-col" align="right" valign="middle" style="padding:0 0 0 12px;white-space:nowrap;">${options.badge}</td>`
              : ""
          }
        </tr>
      </table>
    </td>
  </tr>`;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:16px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${ticketRow}${body}</table>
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
  const bg = "#F8FAFC";
  const border = emerald ? "#10B981" : "#4F46E5";
  const borderWidth = emerald ? "3px" : "4px";
  const titleColor = emerald ? "#059669" : "#4F46E5";
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td style="background-color:${bg};border-left:${borderWidth} solid ${border};border-radius:0 10px 10px 0;padding:16px 20px;">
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

function addQueryParam(url: string, key: string, value: string): string {
  const hashIndex = url.indexOf("#");
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hash = hashIndex >= 0 ? url.slice(hashIndex) : "";
  const separator = base.includes("?") ? "&" : "?";
  return `${base}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}${hash}`;
}

export function surveyBlock(surveyUrl: string): string {
  const stars = [1, 2, 3, 4, 5]
    .map((score) => {
      const href = addQueryParam(surveyUrl, "rating", String(score));
      return `<a href="${esc(href)}" aria-label="Calificar con ${score} estrella${score > 1 ? "s" : ""}" title="Calificar con ${score} estrella${score > 1 ? "s" : ""}" style="display:inline-block;margin:0 3px;font-family:${FONT};font-size:24px;line-height:1;color:#F59E0B;text-decoration:none;">★</a>`;
    })
    .join("");
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;border-collapse:collapse;">
    <tr>
      <td align="center" style="background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:20px;text-align:center;">
        <div style="font-family:${FONT};font-size:16px;font-weight:700;color:#0F172A;margin:0 0 8px 0;">¿Cómo fue tu experiencia?</div>
        <div style="margin:0 0 10px 0;">${stars}</div>
        <p style="margin:0 0 14px 0;font-family:${FONT};font-size:13px;line-height:1.5;color:#64748B;">Tu opinión nos ayuda a mejorar el servicio.</p>
        ${ctaButton(surveyUrl, "Calificar atención", ACCENT.blue)}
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

/** Pie de página limpio para notificaciones internas de Help Desk. */
export function internalFooter(): string {
  return `
  <tr>
    <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;border-radius:0 0 12px 12px;padding:20px 32px;text-align:center;font-family:${FONT};">
      <p style="margin:0 0 6px 0;font-size:12px;line-height:1.5;color:#64748b;"><strong style="color:#475569;">Komanda · Notificación interna de Help Desk</strong></p>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">Responde directamente a este correo si deseas agregar una actualización al ticket.</p>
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
  /** Variante de pie: cliente (por defecto) o interno de Help Desk. */
  footerVariant?: "client" | "internal";
  /** Nombre de la organización configurada en la plataforma. */
  organizacion?: string | null;
}

export function ticketEmailDocument(options: TicketEmailOptions): string {
  const marca = nombreOrganizacion(options.organizacion);
  const brandLabel = String(options.organizacion ?? "").trim()
    ? `${marca} · Soporte`
    : "KOMANDA · SOPORTE";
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
  .ticket-title{font-size:18px !important;}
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
          <td bgcolor="#ffffff" style="background-color:#ffffff;border-bottom:1px solid #e2e8f0;border-radius:12px 12px 0 0;padding:24px 32px 22px 32px;">
            <div style="margin:0 0 16px 0;font-family:${FONT};font-size:11px;line-height:1.4;color:#94A3B8;text-align:center;">-- Por favor responda sobre esta línea --</div>
            <div style="font-family:${FONT};font-size:11px;font-weight:600;letter-spacing:0.05em;text-transform:uppercase;color:#4F46E5;">${esc(brandLabel)}</div>
            <h1 class="ticket-title" style="margin:6px 0 0 0;font-family:${FONT};font-size:20px;line-height:1.3;font-weight:600;color:#0F172A;">${esc(options.title)}</h1>
          </td>
        </tr>
        <tr>
          <td class="ticket-content" style="background-color:#ffffff;padding:32px;font-family:${FONT};font-size:15px;line-height:1.6;color:#334155;">
            ${options.body}
          </td>
        </tr>
        ${options.footerVariant === "internal" ? internalFooter() : footer(options.organizacion)}
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Layout base unificado y plantillas completas
// ---------------------------------------------------------------------------

export interface TicketEmailBaseInput {
  preheader: string;
  /** Título del encabezado: claro y sin repetir datos de la tarjeta. */
  title: string;
  clientName?: string | null;
  /** Párrafo introductorio con HTML controlado (usar `esc()` si es texto plano). */
  introHtml?: string;
  ticketNumber: string;
  /** Badge de estado que acompaña al número de ticket en la tarjeta. */
  badge?: string;
  rows?: InfoRow[];
  /** Secciones adicionales en orden (pasos, callouts, adjuntos, encuesta…). */
  blocks?: string[];
  ctaLabel?: string;
  /** Destino alternativo del CTA (por defecto, el detalle en el Portal). */
  ctaHref?: string;
  /** Variante de pie: cliente (por defecto) o interno de Help Desk. */
  footerVariant?: "client" | "internal";
  ticketId: string;
  organizacion?: string | null;
}

/**
 * Layout base único para todos los correos transaccionales de tickets:
 * encabezado blanco minimalista, tarjeta de resumen con #ticket + badge,
 * contenido específico, CTA único en índigo y footer común.
 */
export function renderTicketEmailBase(input: TicketEmailBaseInput): string {
  const body = [
    greeting(input.clientName),
    input.introHtml ? paragraph(input.introHtml) : "",
    ticketSummaryCard({
      ticketNumber: input.ticketNumber,
      badge: input.badge,
      rows: input.rows,
    }),
    ...(input.blocks ?? []),
    input.ctaHref
      ? `<div style="margin:24px 0 6px 0;">${ctaButton(
          input.ctaHref,
          input.ctaLabel ?? "Abrir ticket en Komanda",
        )}</div>`
      : portalCtas(input.ticketId, input.ctaLabel ?? "Ver mi ticket en el Portal"),
  ]
    .filter(Boolean)
    .join("\n");

  return ticketEmailDocument({
    preheader: input.preheader,
    title: input.title,
    body,
    footerVariant: input.footerVariant,
    organizacion: input.organizacion,
  });
}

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
  const priorityChipHtml = priorityChip(input.priority);
  return renderTicketEmailBase({
    preheader: `Recibimos tu solicitud · Ticket ${input.ticketNumber}`,
    title: "Hemos recibido tu solicitud",
    clientName: input.clientName,
    introHtml:
      "Hemos recibido tu solicitud y generamos un ticket de soporte. Conserva este número para dar seguimiento.",
    ticketNumber: input.ticketNumber,
    badge: statusChip("nuevo"),
    rows: [
      { label: "Asunto", value: esc(input.subject) },
      { label: "Categoría", value: esc(category) },
      { label: "Prioridad", value: priorityChipHtml },
      { label: "Recibido", value: esc(received) },
    ],
    blocks: [
      sectionTitle("¿Qué sigue?"),
      nextSteps(),
      paragraph(
        "Nuestro equipo revisará y clasificará tu solicitud. Luego será asignado a un técnico especialista quien te contactará por este mismo correo con avances o preguntas.",
      ),
    ],
    ticketId: input.ticketId,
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
  return renderTicketEmailBase({
    preheader: `Tu ticket ${input.ticketNumber} fue creado`,
    title: "Tu solicitud ha sido registrada",
    clientName: input.clientName,
    introHtml: "Tu ticket fue creado exitosamente en el Sistema de Soporte.",
    ticketNumber: input.ticketNumber,
    badge: statusChip("nuevo"),
    rows: [{ label: "Asunto", value: esc(normalizeTicketTitle(input.ticketTitle)) }],
    blocks: [
      sectionTitle("¿Qué sigue?"),
      nextSteps(),
      paragraph("Recibirás notificaciones por correo cuando haya actualizaciones en tu ticket."),
    ],
    ticketId: input.ticketId,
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
  return renderTicketEmailBase({
    preheader: `${commenter || "El equipo"} comentó tu ticket ${input.ticketNumber}`,
    title: "Nueva actualización en tu ticket",
    clientName: input.clientName,
    introHtml: "Se añadió un comentario a tu ticket:",
    ticketNumber: input.ticketNumber,
    badge: chip("Comentario", TONES.blue),
    rows: [{ label: "Título", value: esc(normalizeTicketTitle(input.ticketTitle)) }],
    blocks: [
      calloutBlock(input.message ?? "", {
        title: commenter ? `Comentario de ${commenter}` : "Comentario",
      }),
      attachmentsBlock(input.attachments),
    ],
    ctaLabel: "Ver ticket completo",
    ticketId: input.ticketId,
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
  const newStatus = String(input.newStatus ?? "").trim().toLowerCase();
  const isClosed = newStatus === "cerrado";
  const isResolved = newStatus === "resuelto";
  const statusLabelText = statusLabel(input.newStatus);
  return renderTicketEmailBase({
    preheader: `Tu ticket ${input.ticketNumber} está ${statusLabelText.toLowerCase()}`,
    title: isClosed
      ? "Tu ticket fue cerrado"
      : isResolved
        ? "Tu solicitud fue resuelta"
        : "Actualización de estado",
    clientName: input.clientName,
    introHtml: "El estado de tu ticket fue actualizado.",
    ticketNumber: input.ticketNumber,
    badge: statusChip(input.newStatus),
    rows: [{ label: "Título", value: esc(normalizeTicketTitle(input.ticketTitle)) }],
    blocks: [
      paragraph(
        isClosed
          ? "Si necesitas más ayuda, puedes crear una nueva solicitud desde el Portal o responder a este correo para solicitar seguimiento."
          : "Puedes consultar el detalle y las actualizaciones en el Portal de Sistemas.",
      ),
    ],
    ctaLabel: "Ver ticket",
    ticketId: input.ticketId,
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
  return renderTicketEmailBase({
    preheader: `Tu ticket ${input.ticketNumber} fue asignado`,
    title: "Tu ticket fue asignado",
    clientName: input.clientName,
    introHtml: "Tu ticket fue asignado a un técnico de soporte.",
    ticketNumber: input.ticketNumber,
    badge: chip("Asignado", GREEN_BADGE),
    rows: [
      { label: "Título", value: esc(normalizeTicketTitle(input.ticketTitle)) },
      { label: "Especialista asignado", value: esc(assignedName || "Un técnico especialista") },
    ],
    blocks: [
      paragraph(
        "El técnico revisará tu solicitud y te contactará por este correo con avances o preguntas.",
      ),
    ],
    ctaLabel: "Ver ticket en el Portal",
    ticketId: input.ticketId,
    organizacion: input.organizacion,
  });
}

export interface AgentTicketAssignedInput {
  agentName?: string | null;
  ticketNumber: string;
  ticketId: string;
  ticketTitle: string;
  clientName?: string | null;
  branchName?: string | null;
  priority?: string | null;
  slaDueAt?: string | null;
  assignedBy?: string | null;
  /** URL opcional; por defecto apunta a la app interna de Komanda. */
  ticketUrl?: string;
  /** Fecha/hora de referencia opcional para evaluar el vencimiento del SLA. */
  now?: string | number | Date;
  organizacion?: string | null;
}

/**
 * Aviso interno al Agente Y cuando un ticket se le asigna o reasigna.
 * Reutiliza el layout base unificado (encabezado blanco, tarjeta #F8FAFC,
 * botón primario #4F46E5) y apunta al detalle interno del ticket.
 */
export function renderAgentTicketAssignedEmail(input: AgentTicketAssignedInput): string {
  const folio = String(input.ticketNumber ?? "")
    .trim()
    .replace(/^#/, "");
  const title = normalizeTicketTitle(input.ticketTitle);
  const clientName = String(input.clientName ?? "").trim() || "Sin cliente";
  const branchName = String(input.branchName ?? "").trim() || "Sin sucursal";
  const assignedBy = String(input.assignedBy ?? "").trim() || "Sistema";
  const priorityRaw = priorityLabel(input.priority) || "Sin prioridad";
  const priority = priorityRaw.charAt(0).toUpperCase() + priorityRaw.slice(1);
  const sla = shortDate(input.slaDueAt);
  const slaDate = input.slaDueAt ? new Date(input.slaDueAt) : null;
  const now = input.now !== undefined ? new Date(input.now) : new Date();
  const nowMs = Number.isNaN(now.getTime()) ? Date.now() : now.getTime();
  const slaOverdue = Boolean(
    sla && slaDate && !Number.isNaN(slaDate.getTime()) && slaDate.getTime() < nowMs,
  );
  const slaHtml = sla
    ? slaOverdue
      ? `<span style="font-family:${FONT};font-size:14px;color:#DC2626;font-weight:600;">SLA vencido · ${esc(sla)}</span>`
      : `<span style="font-family:${FONT};font-size:14px;color:#1e293b;">SLA ${esc(sla)}</span>`
    : "";
  const prioritySla = sla
    ? `<span style="font-family:${FONT};font-size:14px;color:#1e293b;">${esc(priority)}</span> <span style="color:#94a3b8;">·</span> ${slaHtml}`
    : `<span style="font-family:${FONT};font-size:14px;color:#1e293b;">${esc(priority)}</span>`;

  // Saludo personalizado: primer nombre del agente; si solo hay correo, se usa tal cual.
  const agentRaw = String(input.agentName ?? "").trim();
  const greetingName = agentRaw
    ? agentRaw.includes("@")
      ? agentRaw
      : agentRaw.split(/\s+/)[0]
    : "Agente";

  return renderTicketEmailBase({
    preheader: `Se te ha asignado el ticket #${folio}`,
    title: "Se te ha asignado un ticket",
    clientName: greetingName,
    introHtml: `Se te asignó el ticket <strong>#${esc(folio)}</strong>. Revisa el detalle y da seguimiento desde Komanda.`,
    ticketNumber: folio,
    badge: chip("Asignado", TONES.blue),
    rows: [
      { label: "Título", value: esc(title) },
      { label: "Cliente", value: esc(clientName) },
      { label: "Sucursal", value: esc(branchName) },
      { label: "Prioridad / SLA", value: prioritySla },
      { label: "Asignado por", value: esc(assignedBy) },
    ],
    ctaLabel: "Abrir ticket en Komanda",
    ctaHref: input.ticketUrl || agentTicketUrl(input.ticketId),
    footerVariant: "internal",
    ticketId: input.ticketId,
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
  return renderTicketEmailBase({
    preheader: `Tu ticket ${input.ticketNumber} fue cerrado`,
    title: "Tu solicitud ha sido resuelta",
    clientName: input.clientName,
    ticketNumber: input.ticketNumber,
    badge: chip("Cerrado", GREEN_BADGE),
    rows: [
      { label: "Título", value: esc(normalizeTicketTitle(input.ticketTitle)) },
      { label: "Fecha de cierre", value: esc(closed) },
    ],
    blocks: [
      // Mostrar el comentario de cierre como resumen de la solución aplicada
      calloutBlock(input.closingComment ?? "", {
        title: "Solución aplicada",
        tone: "emerald",
      }),
      attachmentsBlock(input.attachments),
      // Instrucción visible para informar si el problema persiste
      paragraph(
        "Si el problema continúa, puedes responder directamente a este correo para agregar información o adjuntos al ticket.",
        true,
      ),
      // Encuesta de satisfacción del cierre
      surveyBlock(input.surveyUrl),
    ],
    ticketId: input.ticketId,
    organizacion: input.organizacion,
  });
}

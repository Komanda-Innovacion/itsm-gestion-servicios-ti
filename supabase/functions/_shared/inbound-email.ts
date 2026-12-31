/**
 * Limpieza compartida de correos entrantes.
 *
 * Se usa tanto en la ingesta (webhook/Edge Function) como en el procesador de
 * análisis de sentimiento y en el frontend. Sin APIs de Deno a nivel de módulo
 * para poder importarse desde Deno, Node/Vitest y Vite.
 */

export interface CleanedInboundEmailBody {
  /** Respuesta nueva del remitente, sin firma ni historial citado. */
  cleanReply: string;
  /** Historial citado detectado, o null si no hay hilo citado. */
  quotedText: string | null;
  /** Identificador técnico extraído de `<!-- email_id:... -->`. */
  emailId: string | null;
}

const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;
const EMAIL_ID_COMMENT_RE = /<!--\s*email_id\s*:\s*([^\s>]+?)\s*-->/i;
const INBOUND_HEADER_RE =
  /^\s*\*{0,2}(?:Respuesta|Recibido) por correo de:\*{0,2}[^\n]*(?:\n+|$)/i;

const QUOTE_MARKERS: RegExp[] = [
  /\bEl\s+(lun|mar|mié|mie|jue|vie|sáb|sab|dom),?\s+\d{1,2}\s+de?\s+\w+.*escribió:/i,
  /\bEl\s+[^\n]*escribió:/i,
  /\bOn\s+.*wrote:/i,
  /^-{2,}\s*(Mensaje original|Original Message|Forwarded message)/im,
  /(?:^|\n)\s*(?:>\s*)*Soporte Komanda\b[^\n]*/i,
  /(?:^|\n)\s*(?:>\s*)*(?:Ver ticket completo|Ir al Portal)\b[^\n]*/i,
  /(?:^|\n)\s*(?:>\s*)*(?:De|From):\s*[^\n]*(?:Soporte Komanda|soporte@komanda\.mx)[^\n]*/i,
];

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

function stripHtmlTags(text: string): string {
  return text
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*\/\s*(?:p|div|li|tr|h[1-6])\s*>/gi, "\n")
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^<>]*)?\/?>/gi, " ");
}

function stripSignatureTail(text: string): string {
  return text
    .replace(/\n--[ \t]*\n[\s\S]*$/m, "")
    .replace(
      /(?:^|\n)\s*(?:Enviado desde mi|Sent from my)\s+[^\n]*(?=\n|$)/gi,
      "",
    );
}

/**
 * Limpia un texto de correo entrante:
 *  - extrae `email_id` de comentarios HTML y elimina comentarios/etiquetas;
 *  - decodifica entidades HTML básicas;
 *  - quita encabezados autogenerados (`**Respuesta por correo de:** ...`);
 *  - separa la respuesta nueva del historial citado.
 */
export function cleanInboundEmailBody(rawText: string): CleanedInboundEmailBody {
  const raw = String(rawText ?? "").replace(/\r\n?/g, "\n");

  const emailIdMatch = raw.match(EMAIL_ID_COMMENT_RE);
  const emailId = emailIdMatch?.[1]?.trim() || null;

  let text = raw.replace(HTML_COMMENT_RE, "");
  text = stripHtmlTags(text);
  text = text.replace(INBOUND_HEADER_RE, "");
  text = decodeHtmlEntities(text);

  let splitIndex = -1;
  for (const marker of QUOTE_MARKERS) {
    const match = marker.exec(text);
    if (match?.index !== undefined && (splitIndex === -1 || match.index < splitIndex)) {
      splitIndex = match.index;
    }
  }

  const rawReply = splitIndex >= 0 ? text.slice(0, splitIndex) : text;
  const rawQuoted = splitIndex >= 0 ? text.slice(splitIndex) : "";

  const cleanReply = stripSignatureTail(rawReply)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const quotedText = rawQuoted.trim() || null;

  return { cleanReply, quotedText, emailId };
}

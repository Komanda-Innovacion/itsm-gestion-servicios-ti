/**
 * Limpieza compartida de correos entrantes.
 *
 * Se usa tanto en la ingesta (webhook/Edge Function) como en el procesador de
 * análisis de sentimiento y en el frontend. Sin APIs de Deno a nivel de módulo
 * para poder importarse desde Deno, Node/Vitest y Vite.
 */

import { repararMojibakeUtf8 } from "./text-encoding.ts";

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
  /[A-ZÁÉÍÓÚÑa-záéíóúñ0-9\s._-]+ comentó tu ticket TCK-\d+/i,
  /Komanda\s*[-·]\s*Soporte\s+Nuevo comentario/i,
  /-- Por favor responda sobre esta línea --/i,
];

/**
 * El patrón de "X comentó tu ticket TCK-..." puede iniciar en cualquier
 * carácter previo por incluir espacios/letras. Para el corte nos interesa
 * iniciar exactamente en el nombre de quien comentó, no en el mensaje previo.
 */
function encontrarInicioComentarioTicket(
  text: string,
  marker: RegExp,
  match: RegExpExecArray,
): number {
  const baseIndex = match.index ?? 0;
  if (!/comentó tu ticket TCK-\d+/i.test(match[0])) return baseIndex;

  const full = match[0];
  const phraseOffset = full.search(/\s+comentó tu ticket TCK-\d+/i);
  if (phraseOffset < 0) return baseIndex;
  const before = full.slice(0, phraseOffset);

  // Preferimos el nombre capitalizado inmediatamente anterior a la frase.
  const namePattern =
    /(?:^|[\s\n])([A-ZÁÉÍÓÚÑ][\p{L}.'-]*(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}.'-]*){0,4})\s*$/u;
  const nameMatch = namePattern.exec(before);
  if (nameMatch?.index !== undefined) {
    const segment = before.slice(nameMatch.index);
    const leading = segment.search(/\S/);
    return baseIndex + nameMatch.index + Math.max(0, leading);
  }

  // Fallback: inicio de línea o después del último separador de oración.
  const boundaryPattern = /(?:^|\n|\.\.\.|[.!?]\s+|:\s+)/g;
  let lastEnd = 0;
  for (const boundary of before.matchAll(boundaryPattern)) {
    lastEnd = (boundary.index ?? 0) + boundary[0].length;
  }
  const tail = before.slice(lastEnd);
  const leading = tail.search(/\S/);
  return baseIndex + lastEnd + Math.max(0, leading);
}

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
  const raw = repararMojibakeUtf8(String(rawText ?? "")).replace(/\r\n?/g, "\n");

  const emailIdMatch = raw.match(EMAIL_ID_COMMENT_RE);
  const emailId = emailIdMatch?.[1]?.trim() || null;

  let text = raw.replace(HTML_COMMENT_RE, "");
  text = stripHtmlTags(text);
  text = text.replace(INBOUND_HEADER_RE, "");
  text = decodeHtmlEntities(text);

  let earliestIndex = -1;
  for (const marker of QUOTE_MARKERS) {
    const match = marker.exec(text);
    if (match?.index === undefined) continue;
    const markerStart = encontrarInicioComentarioTicket(text, marker, match);
    if (earliestIndex === -1 || markerStart < earliestIndex) {
      earliestIndex = markerStart;
    }
  }

  const rawReply = earliestIndex >= 0 ? text.slice(0, earliestIndex) : text;
  const rawQuoted = earliestIndex >= 0 ? text.slice(earliestIndex) : "";

  const cleanReply = stripSignatureTail(rawReply)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const quotedText = rawQuoted.trim() || null;

  return { cleanReply, quotedText, emailId };
}

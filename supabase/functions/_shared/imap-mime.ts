import {
  IMAP_LIMITS,
  sanitizeAttachmentName,
} from "./imap-limits.ts";
import { decodeBytesWithCharset, repararMojibakeUtf8 } from "./text-encoding.ts";
import {
  INBOUND_MAIL_ATTACHMENT_POLICY,
  validateAttachmentBytes,
  type AttachmentValidationCode,
} from "./attachment-policy.ts";

/**
 * Traduce el código de rechazo de la política compartida al motivo que se
 * registra en `imap_processed_messages` (diagnóstico, sin contenido sensible).
 */
function motivoBloqueo(code: AttachmentValidationCode | undefined, contentType: string): string {
  switch (code) {
    case "tamano_excedido":
      return "Tamaño de adjunto excede límite máximo";
    case "mime_no_permitido":
      return `Tipo de contenido bloqueado: ${contentType}`;
    case "extension_bloqueada":
      return `Extensión de archivo bloqueada: ${contentType}`;
    case "contenido_no_correspondiente":
      return `Falta firma válida para ${contentType}`;
    case "extension_no_permitida":
      return `Extensión de archivo no permitida: ${contentType}`;
    case "extension_mime_inconsistente":
      return `Tipo de contenido inconsistente con la extensión: ${contentType}`;
    case "extension_ausente":
      return "El adjunto no tiene extensión válida";
    default:
      return `Adjunto bloqueado por política: ${contentType}`;
  }
}

export interface ParsedEmailAttachment {
  fileName: string;
  contentType: string;
  contentDisposition: string | null;
  contentId: string | null;
  bytes: Uint8Array;
  inline: boolean;
}

export interface ParsedImapEmail {
  messageId: string | null;
  inReplyTo: string | null;
  references: string[];
  senderEmail: string | null;
  senderName: string | null;
  to: string[];
  cc: string[];
  subject: string;
  messageDate: string | null;
  textBody: string;
  htmlBody: string | null;
  attachments: ParsedEmailAttachment[];
  sizeBytes: number;
  /** Indica si el mensaje contenía al menos un adjunto bloqueado por política. */
  hadBlockedAttachments: boolean;
  /** Número de adjuntos permitidos que quedaron en la lista de attachments. */
  allowedAttachmentCount: number;
  /** Número de adjuntos bloqueados por política (extensión, tamaño o MIME). */
  blockedAttachmentCount: number;
  /** Motivos de bloqueo de cada adjunto (sin contenido sensible). */
  blockedAttachmentReasons: Array<{
    fileName: string;
    extension: string;
    contentType: string;
    reason: string;
  }>;
}

export function sanitizeInboundHtml(html: string): string {
  return String(html || "")
    .replace(/<\s*(script|style|iframe|object|embed|link|meta|form|input|button)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*\/?\s*(script|style|iframe|object|embed|link|meta|form|input|button)\b[^>]*>/gi, "")
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"')
    .replace(/\s+(href|src)\s*=\s*(["'])\s*data:text\/html[^"']*\2/gi, "")
    .trim();
}

function splitHeaderBody(raw: string): [string, string] {
  const separator = raw.indexOf("\r\n\r\n");
  if (separator >= 0) return [raw.slice(0, separator), raw.slice(separator + 4)];
  const lf = raw.indexOf("\n\n");
  if (lf >= 0) return [raw.slice(0, lf), raw.slice(lf + 2)];
  return [raw, ""];
}

function unfoldHeaders(raw: string): Map<string, string> {
  const result = new Map<string, string>();
  let currentName = "";
  let currentValue = "";
  for (const line of raw.replace(/\r\n/g, "\n").split("\n")) {
    if (/^[ \t]/.test(line) && currentName) {
      currentValue += ` ${line.trim()}`;
      continue;
    }
    if (currentName) result.set(currentName, currentValue.trim());
    const separator = line.indexOf(":");
    if (separator < 1) {
      currentName = "";
      currentValue = "";
      continue;
    }
    currentName = line.slice(0, separator).trim().toLowerCase();
    currentValue = line.slice(separator + 1).trim();
  }
  if (currentName) result.set(currentName, currentValue.trim());
  return result;
}

function decodeQuotedPrintable(value: string): Uint8Array {
  const clean = value.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    if (clean[i] === "=" && /^[0-9a-f]{2}$/i.test(clean.slice(i + 1, i + 3))) {
      bytes.push(Number.parseInt(clean.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(clean.charCodeAt(i) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

function stringToRawBytes(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i++) bytes[i] = value.charCodeAt(i) & 0xff;
  return bytes;
}

function bytesToBinaryString(bytes: Uint8Array): string {
  const parts: string[] = [];
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize) as unknown as number[]));
  }
  return parts.join("");
}

function decodeTransfer(value: string, encoding: string): Uint8Array {
  const normalized = encoding.toLowerCase().trim();
  if (normalized === "base64") {
    const binary = atob(value.replace(/\s/g, ""));
    const decoded = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) decoded[i] = binary.charCodeAt(i);
    return decoded;
  }
  if (normalized === "quoted-printable") return decodeQuotedPrintable(value);
  // `value` viene como cadena binaria latin1 del correo crudo: conserva los
  // bytes originales para que cada parte se decodifique con su charset MIME.
  return stringToRawBytes(value);
}

function decodeEncodedWord(value: string): string {
  return value.replace(
    /=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g,
    (_match, charset: string, encoding: string, content: string) => {
      try {
        const bytes =
          encoding.toLowerCase() === "b"
            ? Uint8Array.from(atob(content), (char) => char.charCodeAt(0))
            : decodeQuotedPrintable(content.replace(/_/g, " "));
        return decodeBytesWithCharset(bytes, charset);
      } catch {
        return content;
      }
    },
  );
}

function parameter(header: string, name: string): string | null {
  const match = header.match(new RegExp(`(?:^|;)\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]*))`, "i"));
  return match ? decodeEncodedWord(match[1] ?? match[2] ?? "") : null;
}

function headerValue(headers: Map<string, string>, name: string): string {
  return repararMojibakeUtf8(decodeEncodedWord(headers.get(name) || ""));
}

function normalizeMessageId(value: string | null): string | null {
  if (!value) return null;
  const first = value.match(/<[^>]+>/)?.[0] || value.trim().split(/\s+/)[0];
  return first ? first.toLowerCase() : null;
}

function parseReferences(value: string): string[] {
  return [...value.matchAll(/<[^>]+>/g)].map((match) => match[0].toLowerCase());
}

function parseMessageDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function parseAddress(value: string): { name: string | null; email: string | null } {
  const match = value.match(/^(?:"?([^"<]*)"?\s*)?<([^>]+)>$/);
  const email = (match?.[2] || value).trim().toLowerCase();
  if (!email.includes("@")) return { name: null, email: null };
  return { name: match?.[1]?.trim() || null, email };
}

function splitMultipart(body: string, boundary: string): string[] {
  const marker = `--${boundary}`;
  return body
    .split(marker)
    .slice(1)
    .filter((part) => !part.startsWith("--"))
    .map((part) => part.replace(/^\r?\n/, "").replace(/\r?\n$/, ""));
}

interface MimeState {
  text: string[];
  html: string[];
  attachments: ParsedEmailAttachment[];
  parts: number;
  hadBlockedAttachments: boolean;
  blockedAttachmentCount: number;
  blockedAttachmentReasons: Array<{ fileName: string; extension: string; contentType: string; reason: string }>;
}

function walkPart(
  raw: string,
  state: MimeState,
  depth: number,
  inheritedContentType = "text/plain",
): void {
  if (depth > IMAP_LIMITS.maxMimeDepth || state.parts >= IMAP_LIMITS.maxMimeParts) {
    throw new Error("El correo excede la complejidad MIME permitida");
  }
  state.parts += 1;
  const [headerText, body] = splitHeaderBody(raw);
  const headers = unfoldHeaders(headerText);
  // El boundary y los nombres de archivo son SENSIBLES A MAYÚSCULAS
  // (RFC 2046): se extraen del header ORIGINAL. Solo el tipo de contenido se
  // normaliza a minúsculas para las comparaciones de tipo.
  const contentTypeRaw = headers.get("content-type") || inheritedContentType;
  const contentType = contentTypeRaw.toLowerCase();
  const transfer = headers.get("content-transfer-encoding") || "7bit";
  const disposition = headers.get("content-disposition") || "";
  const boundary = parameter(contentTypeRaw, "boundary");

  if (contentType.startsWith("multipart/") && boundary) {
    for (const child of splitMultipart(body, boundary)) walkPart(child, state, depth + 1);
    return;
  }

  const bytes = decodeTransfer(body, transfer);
  const charset = parameter(contentTypeRaw, "charset");
  const fileName = parameter(disposition, "filename") || parameter(contentTypeRaw, "name");
  const contentId = normalizeMessageId(headers.get("content-id") || null);
  const isAttachment = Boolean(fileName) || disposition.startsWith("attachment");

  if (isAttachment) {
    if (state.attachments.length >= IMAP_LIMITS.maxAttachments) return;

    const safeName = sanitizeAttachmentName(fileName || `adjunto-${state.attachments.length + 1}`);
    const normalizedType = contentType.split(";")[0].trim() || "application/octet-stream";

    // Política compartida con la ruta web (perfil de correo entrante):
    // MIME en la lista blanca, tamaño dentro del límite, ninguna extensión
    // ejecutable en ningún segmento del nombre y firma del contenido
    // coherente con el tipo declarado.
    const veredicto = validateAttachmentBytes(
      safeName,
      normalizedType,
      bytes,
      INBOUND_MAIL_ATTACHMENT_POLICY,
    );

    if (!veredicto.ok) {
      state.blockedAttachmentCount++;
      state.blockedAttachmentReasons.push({
        fileName: safeName,
        extension: (fileName ?? "").split(".").pop() || "unknown",
        contentType: normalizedType,
        reason: motivoBloqueo(veredicto.code, normalizedType),
      });
      return;
    }

    state.attachments.push({
      fileName: safeName,
      contentType: normalizedType,
      contentDisposition: disposition || null,
      contentId,
      bytes,
      inline: disposition.startsWith("inline") || Boolean(contentId),
    });
    return;
  }

  const text = decodeBytesWithCharset(bytes, charset).replace(/\0/g, "").trim();
  if (contentType.startsWith("text/html")) {
    if (text) state.html.push(text.slice(0, IMAP_LIMITS.maxHtmlChars));
  } else if (contentType.startsWith("text/plain") || !contentType) {
    if (text) state.text.push(text.slice(0, IMAP_LIMITS.maxTextChars));
  }
}

export function parseImapEmail(rawBytes: Uint8Array): ParsedImapEmail {
  if (rawBytes.length > IMAP_LIMITS.maxMessageBytes) {
    throw new Error("El mensaje IMAP excede el tamaño máximo");
  }
  const raw = bytesToBinaryString(rawBytes);
  const [headerText] = splitHeaderBody(raw);
  const headers = unfoldHeaders(headerText);
  const from = parseAddress(headerValue(headers, "from"));
  const state: MimeState = { text: [], html: [], attachments: [], parts: 0,
    hadBlockedAttachments: false,
    blockedAttachmentCount: 0,
    blockedAttachmentReasons: [] };
  walkPart(raw, state, 0);

  return {
    messageId: normalizeMessageId(headers.get("message-id") || null),
    inReplyTo: normalizeMessageId(headers.get("in-reply-to") || null),
    references: parseReferences(headers.get("references") || ""),
    senderEmail: from.email,
    senderName: from.name,
    to: headerValue(headers, "to").split(",").map((value) => parseAddress(value).email).filter(Boolean) as string[],
    cc: headerValue(headers, "cc").split(",").map((value) => parseAddress(value).email).filter(Boolean) as string[],
    subject: headerValue(headers, "subject").slice(0, 255) || "Sin asunto",
    messageDate: parseMessageDate(headers.get("date") || null),
    textBody: state.text.join("\n\n").slice(0, IMAP_LIMITS.maxTextChars),
    htmlBody: sanitizeInboundHtml(state.html.join("\n").slice(0, IMAP_LIMITS.maxHtmlChars)) || null,
    attachments: state.attachments,
    sizeBytes: rawBytes.length,
    hadBlockedAttachments: !!state.blockedAttachmentCount,
    allowedAttachmentCount: state.attachments.length,
    blockedAttachmentCount: state.blockedAttachmentCount,
    blockedAttachmentReasons: state.blockedAttachmentReasons,
  };
}

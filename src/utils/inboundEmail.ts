export interface ParsedInboundEmailComment {
  /** Texto nuevo escrito por el remitente, sin el historial citado. */
  newReply: string;
  /** Bloque citado del correo original; cadena vacía si no hay historial. */
  quotedHistory: string;
  /** Correo del remitente extraído del prefijo de respuesta entrante. */
  senderEmail: string | null;
  /** Indica si el comentario tiene el prefijo de respuesta por correo. */
  isInboundEmail: boolean;
}

const INBOUND_PREFIX_RE =
  /^\s*\*\*Respuesta por correo de:\*\*\s*(?:([^\s\n]*@[^\s\n]+))?\s*/i;

const QUOTE_MARKERS: RegExp[] = [
  // Gmail / Apple Mail en español: "El lun, 30 dic 2026 ... escribió:"
  /\bEl\s+(lun|mar|mié|mie|jue|vie|sáb|sab|dom),?\s+\d{1,2}\s+de?\s+\w+[^\n]*escribió:/i,
  // Gmail / Apple Mail en inglés: "On ... wrote:"
  /\bOn\s+[^\n]*wrote:/i,
  // Otros clientes en español que inician con "El ... escribió:"
  /\bEl\s+[^\n]*escribió:/i,
  // Encabezado de reenvío de Outlook / clientes corporativos desde Soporte Komanda
  /(?:^|\n)\s*(?:>\s*)*(?:De|From):\s*[^\n]*(?:Soporte Komanda|soporte@komanda\.mx)[^\n]*/i,
  // Bloque de notificación donde aparece Soporte Komanda en su propia línea
  /(?:^|\n)\s*(?:>\s*)*Soporte Komanda\b[^\n]*/i,
  // Línea de Soporte Komanda con "escribió:"
  /(?:^|\n)\s*(?:>\s*)*[^\n]*(?:Soporte Komanda|soporte@komanda\.mx)[^\n]*escribió:/i,
  // Separador de mensaje original / reenviado
  /(?:^|\n)\s*(?:>\s*)*-{2,}\s*(?:Mensaje original|Original Message|Correo original)\s*-{2,}/i,
];

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/**
 * Limpia un comentario entrante por correo y separa la respuesta nueva del
 * historial citado. No modifica reglas de negocio ni el contenido almacenado:
 * es una transformación de presentación.
 */
export function parseInboundEmailComment(rawBody: string): ParsedInboundEmailComment {
  let body = String(rawBody ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "");

  body = decodeHtmlEntities(body).replace(/<!--[\s\S]*?-->/g, "");

  const prefixMatch = body.match(INBOUND_PREFIX_RE);
  const isInboundEmail = Boolean(prefixMatch);
  const senderEmail = prefixMatch?.[1]?.trim() || null;

  if (prefixMatch) {
    body = body.slice(prefixMatch[0].length);
  }

  body = body.replace(/^\s+/, "").trimEnd();

  let splitIndex = -1;
  for (const marker of QUOTE_MARKERS) {
    const match = marker.exec(body);
    if (match?.index !== undefined && (splitIndex === -1 || match.index < splitIndex)) {
      splitIndex = match.index;
    }
  }

  const newReply = (splitIndex >= 0 ? body.slice(0, splitIndex) : body)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const quotedHistory = splitIndex >= 0 ? body.slice(splitIndex).trim() : "";

  return { newReply, quotedHistory, senderEmail, isInboundEmail };
}

/** Detecta comentarios generados por la recepción de correo entrante. */
export function isInboundEmailComment(rawBody: string): boolean {
  return /\*\*Respuesta por correo de:\*\*/i.test(String(rawBody ?? ""));
}

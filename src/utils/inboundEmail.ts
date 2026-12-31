import {
  cleanInboundEmailBody,
  type CleanedInboundEmailBody,
} from "../../supabase/functions/_shared/inbound-email.ts";

export { cleanInboundEmailBody };
export type { CleanedInboundEmailBody };

export interface ParsedInboundEmailComment extends CleanedInboundEmailBody {
  /** Alias histórico usado por la UI del timeline de comentarios. */
  newReply: string;
  quotedHistory: string;
  senderEmail: string | null;
  isInboundEmail: boolean;
}

const SENDER_PREFIX_RE =
  /^\s*\*{0,2}(?:Respuesta|Recibido) por correo de:\*{0,2}\s*<?([^\s<>]+@[^\s<>]+)>?/i;

/** Detecta comentarios generados por la recepción de correo entrante. */
export function isInboundEmailComment(rawBody: string): boolean {
  const body = String(rawBody ?? "").replace(/<!--[\s\S]*?-->/g, "");
  return (
    /\*{0,2}Respuesta por correo de:\*{0,2}/i.test(body) ||
    /<!--\s*email_id\s*:/i.test(String(rawBody ?? ""))
  );
}

/**
 * Compatibilidad con el componente de comentarios: envuelve el limpiador
 * compartido y añade el remitente del prefijo cuando existe.
 */
export function parseInboundEmailComment(rawBody: string): ParsedInboundEmailComment {
  const cleaned = cleanInboundEmailBody(rawBody);
  const senderMatch = String(rawBody ?? "").replace(/<!--[\s\S]*?-->/g, "").match(SENDER_PREFIX_RE);
  return {
    ...cleaned,
    newReply: cleaned.cleanReply,
    quotedHistory: cleaned.quotedText ?? "",
    senderEmail: senderMatch?.[1]?.trim().toLowerCase() || null,
    isInboundEmail: isInboundEmailComment(rawBody),
  };
}

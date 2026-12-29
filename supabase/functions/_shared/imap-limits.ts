/**
 * Límites defensivos comunes para el lector IMAP y el parser MIME.
 *
 * La política de adjuntos (MIME, tamaño, extensión y firma) vive ahora en el
 * módulo compartido `attachment-policy.ts`, que es la fuente única y el mismo
 * que usa la ruta web. Este archivo conserva la API histórica de la ruta
 * IMAP —los importes de `imap-mime.ts`, `inbound-attachment-receipts.ts` y las
 * pruebas no cambian— pero **delega** las decisiones en el módulo común para
 * que ambas rutas no puedan divergir.
 */
import {
  ATTACHMENT_BLOCKED_EXTENSIONS,
  hasExpectedSignature as hasExpectedSignatureCompartido,
  INBOUND_MAIL_ALLOWED_MIME_TYPES,
  INBOUND_MAIL_ATTACHMENT_POLICY,
  INBOUND_MAIL_MAX_BYTES,
  sanitizeAttachmentName as sanitizeAttachmentNameCompartido,
  validateAttachmentMetadata,
} from "./attachment-policy.ts";

export const IMAP_LIMITS = {
  maxMessageBytes: 25 * 1024 * 1024,
  maxAttachmentBytes: INBOUND_MAIL_MAX_BYTES,
  maxAttachments: 20,
  maxMimeDepth: 10,
  maxMimeParts: 100,
  maxTextChars: 100_000,
  maxHtmlChars: 200_000,
  maxBatchMessages: 25,
  connectionTimeoutMs: 20_000,
  commandTimeoutMs: 30_000,
  lockSeconds: 300,
  /** Tope de UIDs registrados como excluidos en apply_imap_cutover (payload RPC). */
  maxExcludedUidRecords: 100_000,
} as const;

/** MIME admitidos por la ruta de correo entrante (IMAP). */
export const IMAP_ALLOWED_ATTACHMENT_TYPES = new Set(INBOUND_MAIL_ALLOWED_MIME_TYPES);

/** Extensiones ejecutables bloqueadas en la ruta de correo entrante. */
export const IMAP_BLOCKED_EXTENSIONS = ATTACHMENT_BLOCKED_EXTENSIONS;

/** Sanea un nombre de archivo (delegado en el módulo compartido). */
export function sanitizeAttachmentName(value: string, fallback = "adjunto"): string {
  return sanitizeAttachmentNameCompartido(value, fallback);
}

/**
 * Indica si un adjunto cumple la política de metadatos de la ruta de correo
 * entrante (MIME dentro de la lista blanca, extensión no bloqueada y
 * coherente con el MIME).
 *
 * El tamaño y la firma se comprueban aparte, porque en esta ruta el contenido
 * todavía no se ha materializado como `File`.
 */
export function isAllowedAttachment(name: string, contentType: string): boolean {
  const metadata = validateAttachmentMetadata(
    { name, type: contentType, size: 0 },
    contentType.toLowerCase(),
    INBOUND_MAIL_ATTACHMENT_POLICY,
  );
  return metadata.ok;
}

/**
 * Comprueba que el contenido tenga la firma que corresponde al tipo declarado.
 * Delegado en el módulo compartido: la tabla de firmas es la misma que aplica
 * la ruta web.
 */
export function hasExpectedSignature(contentType: string, bytes: Uint8Array): boolean {
  return hasExpectedSignatureCompartido(contentType, bytes);
}

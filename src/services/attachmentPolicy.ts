/**
 * Política de validación de adjuntos de tickets — ruta web (frontend).
 *
 * Este módulo es una **fachada**: la política vive en el módulo compartido
 * `supabase/functions/_shared/attachment-policy.ts`, que es la fuente única y
 * la que usa también el servidor (Edge Function `upload-ticket-attachment`,
 * ruta de correo entrante y ruta IMAP). Se reexporta en lugar de duplicarse
 * para que la validación del navegador y la del servidor no puedan divergir.
 *
 * La validación del cliente se conserva como **defensa en profundidad** y para
 * dar feedback inmediato; la barrera de seguridad real es la validación
 * server-side y la política de Storage que impide la escritura directa
 * (ver `docs/imap-diseno-bypass-adjuntos-p08.md`).
 */
export {
  ATTACHMENT_ALLOWED_MIME_TYPES,
  ATTACHMENT_BLOCKED_EXTENSIONS,
  ATTACHMENT_ERROR_MESSAGES,
  ATTACHMENT_EXTENSION_MIME,
  ATTACHMENT_MAX_BYTES,
  INBOUND_MAIL_ALLOWED_MIME_TYPES,
  INBOUND_MAIL_ATTACHMENT_POLICY,
  INBOUND_MAIL_MAX_BYTES,
  WEB_ATTACHMENT_POLICY,
  attachmentExtension,
  attachmentExtensionSegments,
  buildAttachmentStoragePath,
  normalizeMimeType,
  sanitizeAttachmentName,
  sanitizeStorageSegment,
  validateAttachmentBytes,
  validateAttachmentContent,
  validateAttachmentFile,
  validateAttachmentMetadata,
} from "../../supabase/functions/_shared/attachment-policy.ts";

export type {
  AttachmentMetadata,
  AttachmentPolicyProfile,
  AttachmentValidationCode,
  AttachmentValidationResult,
} from "../../supabase/functions/_shared/attachment-policy.ts";

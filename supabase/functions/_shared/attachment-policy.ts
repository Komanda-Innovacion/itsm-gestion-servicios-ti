/**
 * Política de adjuntos — fuente ÚNICA compartida por las tres rutas de carga:
 *
 *  · Web (frontend + Edge Function `upload-ticket-attachment`): perfil WEB.
 *  · Correo entrante (webhook de Resend): perfil INBOUND_MAIL.
 *  · IMAP (`poll-imap-tickets`): perfil INBOUND_MAIL.
 *
 * Objetivo de seguridad: impedir que un archivo ejecutable o no soportado
 * llegue a Storage/Cloudinary por medio de un MIME declarado (falsificado), de
 * un nombre manipulado (doble extensión, extensión oculta, renombrado) o de
 * un contenido que no corresponde con su tipo.
 *
 * Reglas aplicadas, en este orden:
 *  1. MIME dentro de la lista blanca del perfil.
 *  2. Tamaño dentro del límite del perfil.
 *  3. Extensión: si el perfil la exige, debe existir; en todo caso no debe
 *     estar bloqueada (ejecutables/scripts), debe pertenecer a la lista
 *     blanca y debe ser coherente con el MIME declarado.
 *  4. Contenido: los formatos con firma conocida (PDF, PNG, JPEG, GIF, WEBP,
 *     ZIP/OOXML/Office legado) deben coincidir con el tipo declarado.
 *
 * Diferencias entre perfiles (deliberadas y documentadas):
 *
 *  | Criterio                     | WEB                | INBOUND_MAIL       |
 *  |------------------------------|--------------------|--------------------|
 *  | Límite de tamaño             | 20 MB              | 20 MB              |
 *  | MIME permitidos              | 14 tipos           | 13 tipos           |
 *  | Extensión obligatoria        | sí (fail-closed)   | no                 |
 *  | Lista blanca de extensiones  | sí                 | no                 |
 *
 * Lo que es **idéntico en las dos rutas** (y es lo que decide si algo entra):
 * el conjunto de extensiones ejecutables bloqueadas (sobre todos los segmentos
 * del nombre), la lista blanca de MIME y la tabla de firmas del contenido.
 *
 * Lo que la ruta web exige de más es una restricción de producto, no de
 * seguridad: la extensión debe existir y estar en la lista blanca. En el
 * correo entrante exigirla descartaría correos legítimos cuyo adjunto no
 * trae nombre de archivo o trae una extensión no suportada (`.log`, `.bak`).
 * En las rutas de correo un adjunto bloqueado se omite individualmente y el
 * correo sigue su curso (ticket/comentario) con aviso y auditoría; nunca se
 * almacena el archivo rechazado. En la ruta web el usuario tiene interfaz
 * para corregir el nombre antes de subir.
 *
 * El módulo no usa ninguna API específica de Deno ni del navegador: es
 * TypeScript puro y se importa igual desde las Edge Functions y desde `src/`.
 */

/** Límite máximo por archivo en la ruta web (20 MB). Límite inclusivo. */
export const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

/** Límite máximo por adjunto en las rutas de correo entrante (20 MB, alineado con web). */
export const INBOUND_MAIL_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Lista blanca de tipos MIME aceptados en la ruta web (T5).
 * La unión de los MIME de `ATTACHMENT_EXTENSION_MIME` es exactamente esta lista.
 */
export const ATTACHMENT_ALLOWED_MIME_TYPES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "application/zip",
  "application/x-zip-compressed",
];

/**
 * Lista blanca de tipos MIME de las rutas de correo entrante (IMAP y webhook).
 * Idéntica a la web salvo `application/x-zip-compressed`, que la ruta IMAP
 * nunca aceptó. Es un subconjunto estricto: nada se amplía.
 */
export const INBOUND_MAIL_ALLOWED_MIME_TYPES: readonly string[] = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "text/csv",
  "application/zip",
];

/**
 * Extensiones ejecutables o de script bloqueadas en TODAS las rutas.
 * Compartir el conjunto evita que una ruta acepte lo que la otra bloquea.
 */
export const ATTACHMENT_BLOCKED_EXTENSIONS: ReadonlySet<string> = new Set([
  "ade",
  "adp",
  "app",
  "application",
  "bat",
  "cmd",
  "com",
  "cpl",
  "dll",
  "exe",
  "hta",
  "jar",
  "js",
  "jse",
  "msi",
  "msp",
  "mst",
  "pif",
  "ps1",
  "scr",
  "sh",
  "sys",
  "vbe",
  "vbs",
  "wsf",
  "wsh",
]);

/**
 * Lista blanca de extensiones permitidas y MIME compatibles con cada una.
 */
export const ATTACHMENT_EXTENSION_MIME: Record<string, readonly string[]> = {
  pdf: ["application/pdf"],
  png: ["image/png"],
  jpg: ["image/jpeg", "image/jpg"],
  jpeg: ["image/jpeg", "image/jpg"],
  gif: ["image/gif"],
  webp: ["image/webp"],
  txt: ["text/plain"],
  csv: ["text/csv", "text/plain", "application/vnd.ms-excel"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  zip: ["application/zip", "application/x-zip-compressed"],
};

/** Perfil de política: qué se acepta en una ruta concreta. */
export interface AttachmentPolicyProfile {
  /** Tope de tamaño por archivo, en bytes (límite inclusivo). */
  maxBytes: number;
  /** MIME admitidos por la ruta. */
  allowedMimeTypes: readonly string[];
  /** Si la ruta exige que el archivo tenga extensión válida. */
  requiresExtension: boolean;
  /**
   * Si la ruta exige que la extensión esté en la lista blanca y sea coherente
   * con el MIME declarado.
   */
  enforceExtensionWhitelist: boolean;
}

/** Perfil de la ruta web (frontend y Edge Function de carga). */
export const WEB_ATTACHMENT_POLICY: AttachmentPolicyProfile = {
  maxBytes: ATTACHMENT_MAX_BYTES,
  allowedMimeTypes: ATTACHMENT_ALLOWED_MIME_TYPES,
  requiresExtension: true,
  enforceExtensionWhitelist: true,
};

/** Perfil de las rutas de correo entrante (IMAP y webhook de Resend). */
export const INBOUND_MAIL_ATTACHMENT_POLICY: AttachmentPolicyProfile = {
  maxBytes: INBOUND_MAIL_MAX_BYTES,
  allowedMimeTypes: INBOUND_MAIL_ALLOWED_MIME_TYPES,
  requiresExtension: false,
  enforceExtensionWhitelist: false,
};

/** Códigos de rechazo de la política de adjuntos. */
export type AttachmentValidationCode =
  | "mime_no_permitido"
  | "tamano_excedido"
  | "extension_bloqueada"
  | "extension_no_permitida"
  | "extension_ausente"
  | "extension_mime_inconsistente"
  | "contenido_no_correspondiente";

/**
 * Mensajes mostrados al usuario por cada código de rechazo (ruta web).
 * Contrato de T5: no cambiar sin actualizar la suite y la documentación.
 */
export const ATTACHMENT_ERROR_MESSAGES: Record<AttachmentValidationCode, string> = {
  mime_no_permitido: "Tipo de archivo no permitido",
  tamano_excedido: "El archivo debe ser menor a 20MB",
  extension_bloqueada: "Extensión de archivo no permitida",
  extension_no_permitida: "Extensión de archivo no permitida",
  extension_ausente: "El archivo debe incluir una extensión válida",
  extension_mime_inconsistente: "El tipo de archivo no coincide con su extensión",
  contenido_no_correspondiente:
    "El contenido del archivo no corresponde con su tipo declarado",
};

/** Resultado de la validación de un adjunto. */
export interface AttachmentValidationResult {
  ok: boolean;
  code?: AttachmentValidationCode;
  message?: string;
}

/** Datos mínimos de un archivo para validar sus metadatos. */
export interface AttachmentMetadata {
  name: string;
  type: string;
  size: number;
}

function fail(code: AttachmentValidationCode): AttachmentValidationResult {
  return { ok: false, code, message: ATTACHMENT_ERROR_MESSAGES[code] };
}

/**
 * Normaliza el tipo MIME declarado: minúsculas, sin espacios y sin
 * parámetros (`; charset=utf-8`).
 */
export function normalizeMimeType(value: string): string {
  return String(value ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
}

/**
 * Extrae los segmentos de extensión de un nombre de archivo.
 * Devuelve una lista vacía cuando el nombre no tiene extensión.
 *
 * Reglas aplicadas: se toma solo el nombre base (sin ruta), se normaliza
 * NFKC, se recortan espacios y puntos finales, y se ignoran segmentos
 * vacíos (archivos ocultos como `.exe`).
 */
export function attachmentExtensionSegments(fileName: string): string[] {
  const base = String(fileName ?? "")
    .split(/[\\/]/)
    .pop() ?? "";
  const normalized = base.normalize("NFKC").trim().replace(/[. ]+$/, "");
  if (!normalized) return [];
  return normalized
    .split(".")
    .slice(1)
    .filter((segment) => segment.length > 0)
    .map((segment) => segment.toLowerCase());
}

/** Devuelve la extensión efectiva (último segmento) en minúsculas. */
export function attachmentExtension(fileName: string): string {
  const segments = attachmentExtensionSegments(fileName);
  return segments.length > 0 ? segments[segments.length - 1] : "";
}

/**
 * Valida metadatos del archivo (MIME, tamaño, extensión) sin leer contenido.
 *
 * @param file    Metadatos del archivo (nombre, tipo declarado y tamaño).
 * @param mimeType MIME declarado ya normalizado (por defecto, el del archivo).
 * @param profile Perfil de la ruta (por defecto, la ruta web).
 */
export function validateAttachmentMetadata(
  file: AttachmentMetadata,
  mimeType: string = normalizeMimeType(file.type),
  profile: AttachmentPolicyProfile = WEB_ATTACHMENT_POLICY,
): AttachmentValidationResult {
  if (!profile.allowedMimeTypes.includes(mimeType)) {
    return fail("mime_no_permitido");
  }

  if (file.size > profile.maxBytes) {
    return fail("tamano_excedido");
  }

  const segments = attachmentExtensionSegments(file.name);
  if (segments.length === 0) {
    // En el correo entrante un adjunto sin extensión se acepta con el MIME
    // y la firma; en la web es un rechazo explícito (fail-closed de T5).
    return profile.requiresExtension ? fail("extension_ausente") : { ok: true };
  }

  // Doble extensión o extensión oculta: cualquier segmento ejecutable bloquea.
  if (segments.some((segment) => ATTACHMENT_BLOCKED_EXTENSIONS.has(segment))) {
    return fail("extension_bloqueada");
  }

  const extension = segments[segments.length - 1];
  if (!profile.enforceExtensionWhitelist) {
    // La ruta de correo entrante no exige extensión en la lista blanca: un
    // adjunto legítimo puede llegar como ".log" o ".bak" con MIME text/plain.
    // El bloqueo de extensiones ejecutables (que sí se aplica siempre) es el
    // control de seguridad; la lista blanca es una restricción de la ruta web.
    return { ok: true };
  }

  const allowedMimes = ATTACHMENT_EXTENSION_MIME[extension];
  if (!allowedMimes) {
    return fail("extension_no_permitida");
  }

  if (!allowedMimes.includes(mimeType)) {
    return fail("extension_mime_inconsistente");
  }

  return { ok: true };
}

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

function decodeLatin1(bytes: Uint8Array): string {
  return new TextDecoder("latin1").decode(bytes);
}

/** Reglas de firma por tipo MIME. Sin regla = contenido libre (txt/csv). */
const MIME_SIGNATURE_RULES: Record<string, (bytes: Uint8Array) => boolean> = {
  // El encabezado PDF debe estar en el offset 0. La tolerancia a un preámbulo
  // (ISO 32000-1 §7.5.2) es una concesión del *lector*, no del almacenamiento:
  // aceptarla en el servidor dejaría pasar un ejecutable cuyo primer
  // kilobyte contenga la cadena "%PDF-".
  "application/pdf": (bytes) => decodeLatin1(bytes.slice(0, 5)) === "%PDF-",
  "image/png": (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  "image/jpeg": (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  "image/jpg": (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  "image/gif": (bytes) => decodeLatin1(bytes.slice(0, 4)) === "GIF8",
  "image/webp": (bytes) =>
    decodeLatin1(bytes.slice(0, 4)) === "RIFF" && decodeLatin1(bytes.slice(8, 12)) === "WEBP",
  "application/zip": (bytes) => startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]),
  "application/x-zip-compressed": (bytes) => startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]),
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (bytes) =>
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]),
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": (bytes) =>
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]),
  // Office legado (.doc / .xls): contenedor OLE2 (D0 CF 11 E0) o paquete OOXML.
  "application/msword": (bytes) =>
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0]),
  "application/vnd.ms-excel": (bytes) =>
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) || startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0]),
};

/** Bytes leídos del inicio del archivo para validar la firma. */
const SIGNATURE_READ_BYTES = 16;

/**
 * Indica si el contenido tiene la firma que corresponde al tipo declarado.
 * Los tipos sin firma conocida (txt, csv) se aceptan.
 */
export function hasExpectedSignature(contentType: string, bytes: Uint8Array): boolean {
  const type = normalizeMimeType(contentType);
  const rule = MIME_SIGNATURE_RULES[type];
  if (!rule) return true;
  return rule(bytes);
}

/**
 * Valida que el contenido del archivo sea coherente con el tipo declarado.
 * Solo se aplican reglas a los formatos con firma conocida; el resto se acepta.
 */
export async function validateAttachmentContent(
  file: Blob,
  mimeType: string = normalizeMimeType(file.type),
): Promise<AttachmentValidationResult> {
  const mime = normalizeMimeType(mimeType);
  const head = new Uint8Array(await file.slice(0, SIGNATURE_READ_BYTES).arrayBuffer());

  if (!hasExpectedSignature(mime, head)) {
    return fail("contenido_no_correspondiente");
  }

  return { ok: true };
}

/**
 * Valida un archivo completo (metadatos + contenido).
 * Devuelve `{ ok: true }` o el primer rechazo encontrado.
 */
export async function validateAttachmentFile(
  file: File,
  profile: AttachmentPolicyProfile = WEB_ATTACHMENT_POLICY,
): Promise<AttachmentValidationResult> {
  const mime = normalizeMimeType(file.type);
  const metadata = validateAttachmentMetadata(file, mime, profile);
  if (!metadata.ok) {
    return metadata;
  }
  return await validateAttachmentContent(file, mime);
}

/**
 * Valida un adjunto del que ya se tienen los bytes en memoria (rutas de
 * correo: el contenido llega como `Uint8Array`, no como `File`).
 */
export function validateAttachmentBytes(
  name: string,
  contentType: string,
  bytes: Uint8Array,
  profile: AttachmentPolicyProfile = WEB_ATTACHMENT_POLICY,
): AttachmentValidationResult {
  const mime = normalizeMimeType(contentType);
  const metadata = validateAttachmentMetadata({ name, type: mime, size: bytes.length }, mime, profile);
  if (!metadata.ok) {
    return metadata;
  }
  if (!hasExpectedSignature(mime, bytes)) {
    return fail("contenido_no_correspondiente");
  }
  return { ok: true };
}

/**
 * Sanea un nombre de archivo conservando su forma legible.
 *
 * Reglas: NFKC, se descartan caracteres de control, los separadores de ruta
 * se sustituyen por `_`, el resto del alfabeto se restringe a
 * `[A-Za-z0-9._ -]` y el nombre se recorta a 180 caracteres.
 */
export function sanitizeAttachmentName(value: string, fallback = "adjunto"): string {
  const base = String(value || fallback)
    .normalize("NFKC")
    .split("")
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .replace(/[\\/]/g, "_")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  return base || fallback;
}

/**
 * Sanea un nombre para usarlo como **único segmento** de una ruta de
 * Storage. Es más estricto que `sanitizeAttachmentName`: elimina cualquier
 * secuencia de puntos (para que no pueda aparecer un segmento `..`), quita
 * los puntos del inicio y restringe el alfabeto a `[A-Za-z0-9._-]`.
 *
 * La extensión original se conserva solo si el nombre la traía; la
 * validación de la política decide si esa extensión es admisible.
 */
export function sanitizeStorageSegment(value: string, fallback = "archivo"): string {
  const base = sanitizeAttachmentName(value, fallback)
    .replace(/\.+/g, ".")
    .replace(/^[.\s]+/, "")
    .replace(/[^\w.-]/g, "_")
    .replace(/_+/g, "_")
    .trim()
    .slice(0, 120);
  return base || fallback;
}

/**
 * Construye la ruta canónica de un adjunto en el bucket.
 *
 * La ruta la decide el servidor: `tickets/<ticket_id>/<token>-<nombre>`.
 * - `<ticket_id>`: UUID ya validado.
 * - `<token>`: identificador generado por el servidor (UUID). Hace la ruta
 *   impredecible y garantiza que dos cargas del mismo archivo no colisionen.
 * - `<nombre>`: un único segmento saneado, sin separadores de ruta.
 */
export function buildAttachmentStoragePath(ticketId: string, token: string, fileName: string): string {
  const segment = sanitizeStorageSegment(fileName);
  return `tickets/${ticketId}/${token}-${segment}`;
}

/**
 * Comprueba que un identificador de ticket tenga forma de UUID.
 * No sustituye a la comprobación de existencia: solo evita castear basura.
 */
export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value ?? ""));
}

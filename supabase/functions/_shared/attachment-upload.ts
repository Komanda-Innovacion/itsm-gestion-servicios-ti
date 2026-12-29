/**
 * Orquestación de la carga de adjuntos — lógica pura y testeable.
 *
 * Vive separada de `upload-ticket-attachment/index.ts` (que solo aporta las
 * dependencias de Deno y de Supabase) para que la **decisión de seguridad**
 * pueda ejercitarse de verdad en las pruebas: qué se rechaza, en qué orden y
 * qué se escribe antes de qué.
 *
 * Orden garantizado por este módulo:
 *
 *   1. Identidad           → 401 si no hay sesión `authenticated` válida.
 *   2. Autorización        → 403 si el usuario no puede ver ese ticket.
 *   3. Existencia          → 404 si el ticket no existe.
 *   4. Política del archivo→ 400 si el contenido no cumple la política.
 *   5. Subida              → 500/502/503 si el backend falla.
 *   6. Metadatos           → 500 (con compensación) si falla el registro.
 *   7. Historial           → informativo; nunca invalida la carga.
 *
 * Nada se escribe (ni en Storage ni en la tabla) antes de los pasos 1 a 4.
 */
import {
  buildAttachmentStoragePath,
  isUuid,
  normalizeMimeType,
  validateAttachmentBytes,
  WEB_ATTACHMENT_POLICY,
  type AttachmentValidationCode,
} from "./attachment-policy.ts";

/** Backends de almacenamiento admitidos. */
export type BackendAdjunto = "supabase" | "cloudinary";

/** Datos del archivo que llega al backend (ya leídos en memoria). */
export interface EntradaAdjunto {
  ticketId: string;
  backend: string;
  fileName: string;
  fileType: string;
  /**
   * Contenido del archivo. El tamaño que aplica la política es
   * `bytes.length`: no hay un tamaño declarado que pueda desincronizarse del
   * contenido real.
   */
  bytes: Uint8Array;
}

/** Fila de metadatos tal como queda en `ticket_attachments`. */
export interface AdjuntoRegistrado {
  id: string;
  ticket_id: string;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_backend: BackendAdjunto;
  external_url: string | null;
}

/** Dependencias que aporta el adaptador de la Edge Function. */
export interface ContextoCarga {
  /** Identidad resuelta por `_shared/edge-auth.ts` (null si no hay sesión). */
  userId: string | null;
  /** Rol declarado del JWT. */
  rol: string | null;
  /**
   * Autorización sobre el ticket. La implementa el adaptador llamando a
   * `portal_can_view_ticket` **con el JWT del propio usuario**: la base de
   * datos aplica exactamente la misma regla que las políticas RLS.
   */
  puedeVerTicket(ticketId: string): Promise<boolean>;
  /** Existencia real del ticket (un staff pasa la autorización de cualquier id). */
  ticketExiste(ticketId: string): Promise<boolean>;
  /** Sube el archivo. `ruta` es la clave canónica dentro del bucket. */
  subir(args: {
    ruta: string;
    bytes: Uint8Array;
    mime: string;
    fileName: string;
    ticketId: string;
    backend: BackendAdjunto;
  }): Promise<{ filePath: string; externalUrl: string | null; size: number } | null>;
  /** Registra los metadatos del adjunto. */
  registrar(fila: {
    ticket_id: string;
    file_path: string;
    file_name: string;
    file_type: string;
    file_size: number;
    storage_backend: BackendAdjunto;
    external_url: string | null;
  }): Promise<AdjuntoRegistrado | null>;
  /** Compensación: borra el archivo cuando no se pudieron registrar los metadatos. */
  eliminar(filePath: string, backend: BackendAdjunto): Promise<void>;
  /** Historial del ticket (informativo; un fallo no invalida la carga). */
  registrarHistorial(args: {
    ticketId: string;
    userId: string;
    fileName: string;
    fileSize: number;
    backend: BackendAdjunto;
  }): Promise<void>;
}

/** Resultado de la carga. */
export type ResultadoCarga =
  | { ok: true; attachment: AdjuntoRegistrado }
  | { ok: false; status: number; error: string; code?: AttachmentValidationCode };

/** Normaliza el backend pedido. `null` si no está en la lista blanca. */
export function resolverBackend(valor: string): BackendAdjunto | null {
  const normalizado = String(valor || "supabase").trim().toLowerCase();
  if (normalizado === "supabase" || normalizado === "cloudinary") return normalizado;
  return null;
}

/**
 * Ejecuta la carga completa. Devuelve el veredicto; **no** lanza excepciones
 * por rejections de negocio (las de infraestructura las captura el adaptador).
 */
export async function ejecutarCargaAdjunto(
  contexto: ContextoCarga,
  entrada: EntradaAdjunto,
): Promise<ResultadoCarga> {
  // ── 1. Identidad ────────────────────────────────────────────────────────
  // El `service_role` no es atajo de autorización: este endpoint es de
  // usuario, y sin sesión no hay identidad que validar.
  if (!contexto.userId || contexto.rol !== "authenticated") {
    return { ok: false, status: 401, error: "No autorizado" };
  }

  // ── 2. Autorización sobre el ticket ─────────────────────────────────────
  if (!isUuid(entrada.ticketId)) {
    return { ok: false, status: 400, error: "Ticket inválido" };
  }

  const backend = resolverBackend(entrada.backend);
  if (!backend) {
    return { ok: false, status: 400, error: "Backend de almacenamiento no permitido" };
  }

  const autorizado = await contexto.puedeVerTicket(entrada.ticketId);
  if (!autorizado) {
    return { ok: false, status: 403, error: "No autorizado para este ticket" };
  }

  // ── 3. Existencia del ticket ────────────────────────────────────────────
  const existe = await contexto.ticketExiste(entrada.ticketId);
  if (!existe) {
    return { ok: false, status: 404, error: "Ticket no encontrado" };
  }

  // ── 4. Política del archivo (server-side) ───────────────────────────────
  const veredicto = validateAttachmentBytes(
    entrada.fileName,
    entrada.fileType,
    entrada.bytes,
    WEB_ATTACHMENT_POLICY,
  );
  if (!veredicto.ok) {
    return {
      ok: false,
      status: 400,
      error: veredicto.message || "Archivo no permitido",
      code: veredicto.code,
    };
  }

  const mime = normalizeMimeType(entrada.fileType);

  // ── 5. Subida ───────────────────────────────────────────────────────────
  // La ruta la decide el servidor: UUID (impredecible, sin colisiones) y un
  // único segmento saneado. El cliente no controla la clave del objeto.
  const ruta = buildAttachmentStoragePath(entrada.ticketId, crypto.randomUUID(), entrada.fileName);
  const subida = await contexto.subir({
    ruta,
    bytes: entrada.bytes,
    mime,
    fileName: entrada.fileName,
    ticketId: entrada.ticketId,
    backend,
  });
  if (!subida) {
    return { ok: false, status: 500, error: "No se pudo guardar el archivo" };
  }

  // ── 6. Metadatos (con compensación) ─────────────────────────────────────
  const fila = await contexto.registrar({
    ticket_id: entrada.ticketId,
    file_path: subida.filePath,
    file_name: entrada.fileName,
    file_type: mime,
    file_size: subida.size,
    storage_backend: backend,
    external_url: subida.externalUrl,
  });

  if (!fila) {
    // Sin metadatos el archivo sería huérfano: se elimina.
    await contexto.eliminar(subida.filePath, backend);
    return { ok: false, status: 500, error: "No se pudo registrar el adjunto" };
  }

  // ── 7. Historial (informativo) ──────────────────────────────────────────
  try {
    await contexto.registrarHistorial({
      ticketId: entrada.ticketId,
      userId: contexto.userId,
      fileName: entrada.fileName,
      fileSize: subida.size,
      backend,
    });
  } catch {
    // El historial nunca invalida una carga correcta.
  }

  return { ok: true, attachment: fila };
}

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";
import { connectImap, type ImapMailboxState, type ImapSession } from "../_shared/imap-client.ts";
import { parseImapEmail, type ParsedEmailAttachment } from "../_shared/imap-mime.ts";
import { IMAP_LIMITS, sanitizeAttachmentName } from "../_shared/imap-limits.ts";
import {
  buildCutoverRequest,
  buildDryRunCutoverDiagnostic,
  isHistoricalCutoverMode,
  readCutoverToken,
  type ImapCutoverApplyResult,
  type ImapCutoverRequest,
} from "../_shared/imap-cutover.ts";
import { cleanInboundEmailBody } from "../_shared/inbound-email.ts";
import {
  buildAttachmentKey,
  buildAttachmentStoragePath,
  buildImapInboundIdentity,
} from "../_shared/inbound-attachment-receipts.ts";

const MAILBOX = "INBOX";
const DEFAULT_HOST = "mail.komanda.mx";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const ACTOR_SISTEMA = {
  actor_username: "Servicio IMAP",
  actor_role: "system",
} as const;

/**
 * Registra un evento de auditoría a través de la RPC segura del servidor.
 * Nunca interrumpe la sincronización: la auditoría es best-effort en la EF.
 */
async function registrarEventoAuditoria(
  supabase: SupabaseClient<any>,
  evento: Record<string, unknown>,
): Promise<void> {
  try {
    const { error } = await supabase.rpc("log_audit_event", { p_event: evento });
    if (error) {
      console.warn(
        "[poll-imap-tickets] No se pudo registrar evento de auditoría:",
        sanitizeForLog(error.message),
      );
    }
  } catch (error) {
    console.warn(
      "[poll-imap-tickets] No se pudo registrar evento de auditoría:",
      sanitizeForLog(String(error instanceof Error ? error.message : error)),
    );
  }
}

function resumenCursor(cursor: Record<string, unknown> | null | undefined) {
  if (!cursor) return null;
  return {
    last_processed_uid: Number(cursor.last_processed_uid ?? 0),
    uidvalidity: cursor.uidvalidity ?? null,
    is_initialized: cursor.is_initialized === true,
  };
}

function metricasBase(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    messages_found: 0,
    messages_processed: 0,
    tickets_created: 0,
    comments_created: 0,
    skipped: 0,
    errors: 0,
    attachments_processed: 0,
    attachments_downloaded: 0,
    attachments_rejected: 0,
    blocked_messages: 0,
    ...extra,
  };
}

function asInteger(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : fallback;
}

/**
 * P0-8: redacta datos de entrada (tokens, hex largos) de los mensajes de error
 * antes de persistirlos en bitácoras. Un error de PostgRES/RPC nunca debe
 * guardar el valor que envió el llamador.
 */
function sanitizeForLog(message: string): string {
  return message
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[uuid_redactado]")
    .replace(/[0-9a-f]{32,}/gi, "[hex_redactado]")
    .slice(0, 1000);
}

function dateForImap(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) throw new Error("since debe tener formato YYYY-MM-DD");
  return date.toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).replace(/ /g, "-");
}

function escaparHtmlBasico(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Construye el aviso visible que se añade al texto del correo cuando la
 * política de adjuntos omite uno o más archivos: el mensaje sí genera ticket
 * o comentario, pero el usuario debe saber que faltó el adjunto.
 */
function construirAvisoAdjuntosOmitidos(
  razones: Array<{ fileName: string; reason: string }>,
  total: number,
): string {
  if (total <= 0) return "";
  const detalle = razones
    .slice(0, 5)
    .map((item) => `${item.fileName || "adjunto"} (${item.reason})`)
    .join("; ");
  const restantes = razones.length > 5 ? `; y ${razones.length - 5} más` : "";
  return `[Aviso: ${total} adjunto(s) omitido(s) por política de seguridad: ${detalle}${restantes}]`
    .slice(0, 1000);
}

/**
 * Búsqueda de los UIDs que el corte marcaría como excluidos (solo lectura).
 * El modo recovery no excluye mensajes: devuelve vacío.
 */
async function searchCutoverUids(
  session: ImapSession,
  request: ImapCutoverRequest,
  body: Record<string, unknown>,
): Promise<bigint[]> {
  if (request.mode === "since") {
    const since = dateForImap(String(body?.since || ""));
    return session.searchUid(`SINCE ${since} UID 1:${request.cutoffUid}`);
  }
  if (request.mode === "latest") {
    const all = await session.searchUid(`UID 1:${request.cutoffUid}`);
    return all.slice(-Math.min(request.latestLimit || 10, IMAP_LIMITS.maxBatchMessages));
  }
  if (request.mode === "uid") {
    return session.searchUid(`UID ${request.fromUid}:${request.cutoffUid}`);
  }
  return [];
}

async function sourcePath(
  ticketId: string,
  attachmentKey: string,
  attachment: ParsedEmailAttachment,
): Promise<string> {
  return buildAttachmentStoragePath(ticketId, attachmentKey, attachment.fileName);
}

async function storeAttachments(
  supabase: SupabaseClient<any>,
  ticketId: string,
  messageId: string,
  attachments: ParsedEmailAttachment[],
): Promise<number> {
  let stored = 0;
  for (const [index, attachment] of attachments.entries()) {
    const attachmentKey = await buildAttachmentKey(
      messageId,
      index,
      attachment.fileName,
      attachment.contentType,
      attachment.bytes,
    );
    const path = await sourcePath(ticketId, attachmentKey, attachment);
    const previousReceipt = await supabase.from("inbound_attachment_receipts")
      .select("status, attempts")
      .eq("message_id", messageId)
      .eq("attachment_key", attachmentKey)
      .maybeSingle();
    if (previousReceipt.error) {
      throw new Error(`No se pudo leer receipt de adjunto: ${previousReceipt.error.message}`);
    }
    if (previousReceipt.data?.status === "metadata_saved") {
      stored += 1;
      continue;
    }
    const nextStatus = previousReceipt.data?.status === "uploaded" ? "uploaded" : "pending";
    const receipt = await supabase.from("inbound_attachment_receipts").upsert({
      message_id: messageId,
      ticket_id: ticketId,
      attachment_key: attachmentKey,
      storage_path: path,
      file_name: attachment.fileName,
      content_type: attachment.contentType,
      file_size: attachment.bytes.length,
      storage_backend: "supabase",
      status: nextStatus,
       attempts: Number(previousReceipt.data?.attempts ?? 0) + 1,
      last_error: null,
      updated_at: new Date().toISOString(),
    }, { onConflict: "message_id,attachment_key" }).select("status").single();
    if (receipt.error) throw new Error(`No se pudo registrar intención de adjunto: ${receipt.error.message}`);
    const receiptStatus = receipt.data?.status;
    const existingMetadata = await supabase
      .from("ticket_attachments")
      .select("id")
      .eq("ticket_id", ticketId)
      .eq("file_path", path)
      .maybeSingle();
    if (existingMetadata.data?.id && !existingMetadata.error) {
      await supabase.from("inbound_attachment_receipts").update({
        status: "metadata_saved",
        last_error: null,
        updated_at: new Date().toISOString(),
      }).eq("message_id", messageId).eq("attachment_key", attachmentKey);
      stored += 1;
      continue;
    }

    if (receiptStatus !== "uploaded") {
      const upload = await supabase.storage.from("ticket-attachments").upload(path, attachment.bytes, {
        contentType: attachment.contentType,
        upsert: true,
      });
      if (upload.error) {
        await supabase.from("inbound_attachment_receipts").update({
          status: "error",
          last_error: sanitizeForLog(upload.error.message),
          updated_at: new Date().toISOString(),
        }).eq("message_id", messageId).eq("attachment_key", attachmentKey);
        continue;
      }
      await supabase.from("inbound_attachment_receipts").update({
        status: "uploaded",
        last_error: null,
        updated_at: new Date().toISOString(),
      }).eq("message_id", messageId).eq("attachment_key", attachmentKey);
    }

    const metadata = await supabase.from("ticket_attachments").insert({
      ticket_id: ticketId,
      file_path: path,
      file_name: attachment.fileName,
      file_type: attachment.contentType,
      file_size: attachment.bytes.length,
      storage_backend: "supabase",
      external_url: null,
    });
    if (metadata.error) {
      await supabase.from("inbound_attachment_receipts").update({
        status: "error",
        last_error: sanitizeForLog(metadata.error.message),
        updated_at: new Date().toISOString(),
      }).eq("message_id", messageId).eq("attachment_key", attachmentKey);
      console.error("[poll-imap-tickets] No se pudo registrar adjunto:", metadata.error.message);
      continue;
    }

    const history = await supabase.from("ticket_history").insert({
      ticket_id: ticketId,
      user_id: null,
      actor_nombre: "correo",
      actor_tipo: "email",
      accion: "adjunto",
      detalle: `Adjunto por correo IMAP: ${attachment.fileName} (${attachment.bytes.length} bytes)`,
      metadata: {
        canal: "imap",
        file_name: attachment.fileName,
        file_size: attachment.bytes.length,
        content_type: attachment.contentType,
        inline: attachment.inline,
      },
    });
    if (history.error) {
      console.warn("[poll-imap-tickets] Metadata guardada sin historial:", history.error.message);
    }
    await supabase.from("inbound_attachment_receipts").update({
      status: "metadata_saved",
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("message_id", messageId).eq("attachment_key", attachmentKey);
    stored += 1;
  }
  return stored;
}

async function markHistorical(
  supabase: SupabaseClient<any>,
  uids: bigint[],
  uidValidity: bigint,
  reason: string,
): Promise<void> {
  if (uids.length === 0) return;
  const rows = uids.map((uid) => ({
    mailbox: MAILBOX,
    uidvalidity: Number(uidValidity),
    uid: Number(uid),
    status: "skipped",
    outcome: reason,
    subject: null,
    processed_at: new Date().toISOString(),
  }));
  const { error } = await supabase
    .from("imap_processed_messages")
    .upsert(rows, { onConflict: "mailbox,uidvalidity,uid", ignoreDuplicates: true });
  if (error) throw new Error(`No se pudo registrar el histórico excluido: ${error.message}`);
}

async function ejecutar(req: Request): Promise<Response> {
  const auth = await autorizarLlamada(req);
  if (!auth.autorizado || auth.rol !== "service_role") {
    return respuestaNoAutorizado({});
  }
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const body = await req.json().catch(() => ({}));
  const mode = body?.mode || "cold";
  const trigger = typeof body?.trigger === "string" && body.trigger.trim()
    ? body.trigger.trim().slice(0, 40)
    : "manual";
  const dryRun = mode === "dry_run" || body?.dry_run === true;
  const historicalCutover = isHistoricalCutoverMode(mode);
  const cutoverRequest = buildCutoverRequest(mode, body);
  const cutoverToken = readCutoverToken(req.headers);

  const auditarFalloPrevio = async (motivo: string, etapa: string, descripcion: string) => {
    await registrarEventoAuditoria(supabase, {
      ...ACTOR_SISTEMA,
      action: "IMAP_SYNC_FAILED",
      module: "imap",
      entity_type: "imap_run",
      entity_description: descripcion,
      change_reason: motivo,
      severity: "HIGH",
      additional_data: {
        mode: String(mode),
        trigger,
        status: "error",
        success: false,
        resultado: "error",
        error_stage: etapa,
        error_message: motivo,
        ...metricasBase(),
      },
    });
  };

  // Desglose estricto de autorización: los modos historical (since/latest/uid/recovery)
  // NUNCA pueden aplicar un corte sin un token válido consumido por la RPC
  // apply_imap_cutover en el servidor. No se acepta: parámetro booleano, texto
  // en body, query parameter, respuesta informativa, ni rol authenticated
  // genérico. La validación es exclusivamente el token x-imap-cutover-token.
  if (historicalCutover && !cutoverRequest) {
    await auditarFalloPrevio(
      "Modo histórico con parámetros incompatibles con el modo seleccionado",
      "validacion",
      "Sincronización IMAP histórica rechazada por parámetros inválidos",
    );
    return json({
      ok: false,
      error: "Modo historical: parámetros del cuerpo incompatibles con el modo seleccionado",
    }, 400);
  }
  if (historicalCutover && !dryRun && !cutoverToken) {
    await auditarFalloPrevio(
      "Modo histórico sin autorización de corte",
      "autorizacion",
      "Sincronización IMAP histórica rechazada por falta de autorización",
    );
    return json({
      ok: false,
      error: "Modo historical requiere token de corte x-imap-cutover-token en headers",
    }, 403);
  }
  const batchSize = Math.min(
    IMAP_LIMITS.maxBatchMessages,
    Math.max(1, asInteger(body?.limit, IMAP_LIMITS.maxBatchMessages)),
  );
  const host = Deno.env.get("IMAP_HOST") || DEFAULT_HOST;
  const port = asInteger(Deno.env.get("IMAP_PORT"), 993);
  const username = Deno.env.get("IMAP_USERNAME") || "";
  const password = Deno.env.get("IMAP_PASSWORD") || "";
  if (!username || !password || port < 1 || port > 65535) {
    await auditarFalloPrevio(
      "La configuración IMAP no está completa",
      "configuracion",
      "Sincronización IMAP no ejecutada por configuración incompleta",
    );
    return json({ ok: false, error: "La configuración IMAP no está completa" }, 500);
  }

  const lockToken = crypto.randomUUID();
  const started = Date.now();
  let runId: string | null = null;
  let session: ImapSession | null = null;
  let state: ImapMailboxState | null = null;
  let syncSuccess = false;
  let failureReason: string | null = null;
  let cursorBefore: Record<string, unknown> | null = null;
  let metricasParciales: Record<string, unknown> = {};
  type ResultadoAuditoria = {
    action: "IMAP_SYNC" | "IMAP_SYNC_FAILED";
    status: string;
    severity: "INFO" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    description: string;
    reason: string | null;
    metrics: Record<string, unknown>;
  };
  let resultadoAuditoria: ResultadoAuditoria | null = null;

  try {
    // =========================================================================
    // P0-5: ENSAYO (dry_run) de corte histórico.
    //
    // Ruta deliberadamente SIN escrituras: no reclama lock, no abre bitácora,
    // no consume autorizaciones, no marca históricos, no modifica cursor,
    // receipts ni UIDVALIDITY. Solo examina el buzón (EXAMINE de solo lectura)
    // y describe lo que ocurriría mediante el builder puro.
    // =========================================================================
    if (historicalCutover && dryRun) {
      // Esta ruta garantiza cero escrituras (diagnóstico de solo lectura);
      // por ello tampoco registra auditoría ni bitácora de ejecución.
      session = await connectImap(host, port, username, password, IMAP_LIMITS.commandTimeoutMs);
      state = await session.examine(MAILBOX);
      const foundUids = await searchCutoverUids(session, cutoverRequest!, body);
      return json(buildDryRunCutoverDiagnostic(
        cutoverRequest!,
        Number(state.uidValidity),
        Number(state.uidNext),
        foundUids,
        batchSize,
      ));
    }

    // =========================================================================
    // CORTE HISTÓRICO REAL (since/latest/uid/recovery).
    //
    // P0-4 — orden innegociable:
    //   1. Reclamar lock (si está ocupado: conflicto explícito, token INTACTO).
    //   2. Observar buzón y validar estado (409/no-op sin consumir nada).
    //   3. apply_imap_cutover: consume Y aplica en una sola transacción SQL.
    // El token nunca se quema sin que el corte se aplique.
    // =========================================================================
    if (historicalCutover) {
      const claim = await supabase.rpc("claim_imap_sync", {
        p_mailbox: MAILBOX,
        p_host: host,
        p_port: port,
        p_username: username,
        p_lock_token: lockToken,
        p_lock_seconds: IMAP_LIMITS.lockSeconds,
      });
      if (claim.error) throw new Error(`No se pudo adquirir el lock IMAP: ${claim.error.message}`);
      const cursor = Array.isArray(claim.data) ? claim.data[0] : claim.data;
      if (!cursor?.claimed) {
        cursorBefore = resumenCursor(cursor);
        // Conflicto explícito: la autorización NO fue consumida y puede
        // reintentarse al término de la ejecución en curso. Evidencia en bitácora.
        await supabase.from("imap_run_log").insert({
          mailbox: MAILBOX,
          status: "cold",
          error_message:
            "Corte histórico no iniciado: lock ocupado por otra ejecución; el token NO fue consumido.",
          finished_at: new Date().toISOString(),
          duration_ms: Date.now() - started,
        });
        resultadoAuditoria = {
          action: "IMAP_SYNC",
          status: "omitted",
          severity: "LOW",
          description: "Corte histórico de correo IMAP omitido: ya hay una ejecución en curso",
          reason: "Otra ejecución de IMAP está en curso; la autorización no fue consumida",
          metrics: metricasBase({ resultado: "omitida", success: false }),
        };
        return json({
          ok: false,
          requiere_aprobacion: true,
          reason: "ejecucion_en_curso",
          error:
            "Otra ejecución de IMAP está en curso; la autorización no fue consumida. Reintente al terminar.",
        }, 409);
      }
      cursorBefore = resumenCursor(cursor);

      const run = await supabase.from("imap_run_log").insert({
        mailbox: MAILBOX,
        status: "running",
        from_uid: Number(cursor.last_processed_uid ?? 0) + 1,
      }).select("id").single();
      if (run.error) throw new Error(`No se pudo iniciar la bitácora IMAP: ${run.error.message}`);
      runId = run.data.id;

      session = await connectImap(host, port, username, password, IMAP_LIMITS.commandTimeoutMs);
      state = await session.examine(MAILBOX);

      const observed = await supabase.rpc("update_imap_observation", {
        p_mailbox: MAILBOX,
        p_lock_token: lockToken,
        p_uidvalidity: Number(state.uidValidity),
        p_uidnext: Number(state.uidNext),
      });
      if (observed.error) throw new Error(`No se pudo guardar la observación IMAP: ${observed.error.message}`);

      const storedUidvalidity = Number(cursor.uidvalidity ?? 0);
      if (cutoverRequest!.mode !== "recovery") {
        if (storedUidvalidity && storedUidvalidity !== Number(state.uidValidity)) {
          // Parada deliberada: no es error de ejecución ni consume el token.
          syncSuccess = true;
          await supabase.from("imap_run_log").update({
            status: "cold",
            finished_at: new Date().toISOString(),
            duration_ms: Date.now() - started,
            uidvalidity: Number(state.uidValidity),
            uidnext_observed: Number(state.uidNext),
            error_message:
              "UIDVALIDITY cambió: se requiere aprobación de recuperación; el token no fue consumido.",
          }).eq("id", runId);
          resultadoAuditoria = {
            action: "IMAP_SYNC",
            status: "cold",
            severity: "LOW",
            description: "Corte histórico de correo IMAP detenido: cambió el identificador del buzón",
            reason: "UIDVALIDITY cambió: se requiere aprobación de recuperación; el token no fue consumido",
            metrics: metricasBase({
              uidvalidity: Number(state.uidValidity),
              uidnext_observed: Number(state.uidNext),
            }),
          };
          return json({
            ok: false,
            requiere_aprobacion: true,
            reason: "uidvalidity_cambio",
            previous_uidvalidity: storedUidvalidity,
            uidvalidity: Number(state.uidValidity),
          }, 409);
        }
      } else if (!storedUidvalidity || storedUidvalidity === Number(state.uidValidity)) {
        // P0-6: recovery sin discrepancia real = no-op informativo.
        // No se inicializa cursor, no se excluyen mensajes, no se consume el token.
        syncSuccess = true;
        await supabase.from("imap_run_log").update({
          status: "cold",
          finished_at: new Date().toISOString(),
          duration_ms: Date.now() - started,
          uidvalidity: Number(state.uidValidity),
          uidnext_observed: Number(state.uidNext),
          error_message:
            "Recuperación UIDVALIDITY solicitada sin discrepancia: no-op; el token no fue consumido.",
        }).eq("id", runId);
        resultadoAuditoria = {
          action: "IMAP_SYNC",
          status: "cold",
          severity: "LOW",
          description: "Recuperación de correo IMAP sin cambios: no había discrepancia de buzón",
          reason: "Recuperación UIDVALIDITY solicitada sin discrepancia; el token no fue consumido",
          metrics: metricasBase({
            uidvalidity: Number(state.uidValidity),
            uidnext_observed: Number(state.uidNext),
          }),
        };
        return json({
          ok: true,
          mode: "recovery",
          noop: true,
          reason: "sin_discrepancia",
          uidvalidity: Number(state.uidValidity),
          nota:
            "No había discrepancia UIDVALIDITY; no se consumió la autorización ni se modificó el cursor.",
        });
      }

      // Exclusiones previstas (solo lectura sobre el buzón). El modo recovery
      // no excluye mensajes: la recuperación solo realinea el cursor.
      const excludedUids = cutoverRequest!.mode === "recovery"
        ? []
        : await searchCutoverUids(session, cutoverRequest!, body);
      const registros = excludedUids
        .slice(0, IMAP_LIMITS.maxExcludedUidRecords)
        .map((uid) => Number(uid));

      // P0-1/P0-4: consumo + aplicación atómicos en PostgreSQL.
      const appliedRes = await supabase.rpc("apply_imap_cutover", {
        p_approval_token: cutoverToken,
        p_mailbox: MAILBOX,
        p_uidvalidity: Number(state.uidValidity),
        p_uidnext: Number(state.uidNext),
        p_cutoff_uid: cutoverRequest!.cutoffUid,
        p_mode: cutoverRequest!.mode,
        p_from_uid: cutoverRequest!.fromUid,
        p_since_date: cutoverRequest!.sinceDate,
        p_latest_limit: cutoverRequest!.latestLimit,
        p_lock_token: lockToken,
        p_excluded_uids: registros,
      });
      if (appliedRes.error) {
        // La transacción SQL quedó revertida: el token NO fue consumido.
        throw new Error(`No se pudo aplicar el corte autorizado: ${appliedRes.error.message}`);
      }
      const applied = (Array.isArray(appliedRes.data) ? appliedRes.data[0] : appliedRes.data) as
        | ImapCutoverApplyResult
        | null;

      if (!applied || applied.authorized !== true || applied.applied !== true) {
        const reason = applied?.reason || "no_valida";
        if (reason === "sin_discrepancia") {
          syncSuccess = true;
          resultadoAuditoria = {
            action: "IMAP_SYNC",
            status: "cold",
            severity: "LOW",
            description: "Recuperación de correo IMAP sin cambios: no había discrepancia de buzón",
            reason: "No se consumió la autorización ni se modificó el cursor",
            metrics: metricasBase({
              uidvalidity: Number(state.uidValidity),
              uidnext_observed: Number(state.uidNext),
            }),
          };
          return json({
            ok: true,
            mode: "recovery",
            noop: true,
            reason: "sin_discrepancia",
            nota:
              "No había discrepancia UIDVALIDITY; no se consumió la autorización ni se modificó el cursor.",
          });
        }
        if (reason === "uidvalidity_cambio") {
          syncSuccess = true;
          resultadoAuditoria = {
            action: "IMAP_SYNC",
            status: "cold",
            severity: "LOW",
            description: "Corte histórico de correo IMAP detenido: cambió el identificador del buzón",
            reason: "UIDVALIDITY cambió durante la aplicación del corte",
            metrics: metricasBase({
              uidvalidity: Number(state.uidValidity),
              uidnext_observed: Number(state.uidNext),
            }),
          };
          return json({
            ok: false,
            requiere_aprobacion: true,
            reason: "uidvalidity_cambio",
            previous_uidvalidity: storedUidvalidity,
            uidvalidity: Number(state.uidValidity),
          }, 409);
        }
        if (reason === "sin_lock") {
          failureReason = "El lock expiró a mitad de la ejecución; el token no fue consumido";
          resultadoAuditoria = {
            action: "IMAP_SYNC_FAILED",
            status: "error",
            severity: "HIGH",
            description: "No se aplicó el corte histórico de correo IMAP",
            reason: failureReason,
            metrics: metricasBase({ error_stage: "aplicacion_corte", resultado: "error", success: false }),
          };
          return json({
            ok: false,
            requiere_aprobacion: true,
            reason: "ejecucion_en_curso",
            error: "El lock venció antes de aplicar el corte; la autorización no fue consumida.",
          }, 409);
        }
        // no_valida: token inválido, vencido, ya usado o no coincidente.
        failureReason = `Autorización de corte no válida (${reason}); corte no aplicado`;
        resultadoAuditoria = {
          action: "IMAP_SYNC_FAILED",
          status: "error",
          severity: "HIGH",
          description: "No se aplicó el corte histórico de correo IMAP",
          reason: failureReason,
          metrics: metricasBase({ error_stage: "autorizacion", resultado: "error", success: false }),
        };
        return json({
          ok: false,
          error:
            "Autorización de corte no válida: token inválido, vencido, ya usado o no coincidente con buzón, UIDVALIDITY, UIDNEXT, punto de corte o modo.",
        }, 403);
      }

      // Autorizado y aplicado (misma transacción): registrar resultado.
      syncSuccess = true;
      if (cutoverRequest!.mode === "recovery") {
        await supabase.from("imap_run_log").update({
          status: "ok",
          finished_at: new Date().toISOString(),
          duration_ms: Date.now() - started,
          uidvalidity: Number(state.uidValidity),
          uidnext_observed: Number(state.uidNext),
          error_message: "UIDVALIDITY recuperada con autorización; no se importaron históricos.",
        }).eq("id", runId);
        resultadoAuditoria = {
          action: "IMAP_SYNC",
          status: "ok",
          severity: "MEDIUM",
          description: "Recuperación de correo IMAP aplicada con autorización",
          reason: "UIDVALIDITY recuperada; no se importaron mensajes históricos",
          metrics: metricasBase({
            uidvalidity: Number(state.uidValidity),
            uidnext_observed: Number(state.uidNext),
          }),
        };
        return json({
          ok: true,
          recuperacion_uidvalidity: true,
          authorization_id: applied.authorization_id,
          uidvalidity: Number(state.uidValidity),
          cutoff_uid: cutoverRequest!.cutoffUid,
          mensajes_procesados: 0,
        });
      }
      await supabase.from("imap_run_log").update({
        status: "ok",
        skipped: excludedUids.length,
        from_uid: registros.length ? registros[0] : null,
        to_uid: registros.length ? registros[registros.length - 1] : null,
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - started,
        uidvalidity: Number(state.uidValidity),
        uidnext_observed: Number(state.uidNext),
      }).eq("id", runId);
      resultadoAuditoria = {
        action: "IMAP_SYNC",
        status: "ok",
        severity: "MEDIUM",
        description: "Corte histórico de correo IMAP aplicado con autorización",
        reason: `Se excluyeron ${excludedUids.length} mensaje(s) histórico(s) del procesamiento`,
        metrics: metricasBase({
          messages_found: excludedUids.length,
          skipped: excludedUids.length,
          from_uid: registros.length ? registros[0] : null,
          to_uid: registros.length ? registros[registros.length - 1] : null,
          uidvalidity: Number(state.uidValidity),
          uidnext_observed: Number(state.uidNext),
        }),
      };
      return json({
        ok: true,
        mode,
        autorizado: true,
        authorization_id: applied.authorization_id,
        mensajes_encontrados: excludedUids.length,
        exclusiones_registradas: registros.length,
        uids_mostrados: excludedUids.slice(0, batchSize).map(Number),
      });
    }

    // =========================================================================
    // Flujo no-histórico (cold / incremental / dry_run literal). Sin cambios de
    // comportamiento: ninguna de estas rutas consume autorizaciones.
    // =========================================================================
    const claim = await supabase.rpc("claim_imap_sync", {
      p_mailbox: MAILBOX,
      p_host: host,
      p_port: port,
      p_username: username,
      p_lock_token: lockToken,
      p_lock_seconds: IMAP_LIMITS.lockSeconds,
    });
    if (claim.error) throw new Error(`No se pudo adquirir el lock IMAP: ${claim.error.message}`);
    const cursor = Array.isArray(claim.data) ? claim.data[0] : claim.data;
    if (!cursor?.claimed) {
      cursorBefore = resumenCursor(cursor);
      resultadoAuditoria = {
        action: "IMAP_SYNC",
        status: "omitted",
        severity: "LOW",
        description: "Sincronización IMAP omitida: ya hay una ejecución en curso",
        reason: "No se ejecutó porque otra sincronización estaba en curso",
        metrics: metricasBase({ resultado: "omitida", success: false }),
      };
      return json({ ok: true, skipped: true, reason: "ya_hay_una_ejecucion_en_curso" });
    }
    cursorBefore = resumenCursor(cursor);

    const run = await supabase.from("imap_run_log").insert({
      mailbox: MAILBOX,
      status: "running",
      from_uid: Number(cursor.last_processed_uid ?? 0) + 1,
    }).select("id").single();
    if (run.error) throw new Error(`No se pudo iniciar la bitácora IMAP: ${run.error.message}`);
    runId = run.data.id;

    session = await connectImap(host, port, username, password, IMAP_LIMITS.commandTimeoutMs);
    state = await session.examine(MAILBOX);
    const observed = await supabase.rpc("update_imap_observation", {
      p_mailbox: MAILBOX,
      p_lock_token: lockToken,
      p_uidvalidity: Number(state.uidValidity),
      p_uidnext: Number(state.uidNext),
    });
    if (observed.error) throw new Error(`No se pudo guardar UIDNEXT: ${observed.error.message}`);

    const currentUidValidity = Number(cursor.uidvalidity ?? 0);
    if (currentUidValidity && currentUidValidity !== Number(state.uidValidity)) {
      return json({
        ok: false,
        requiere_aprobacion: true,
        reason: "uidvalidity_cambio",
        previous_uidvalidity: currentUidValidity,
        uidvalidity: Number(state.uidValidity),
      }, 409);
    }

    if (!cursor.is_initialized && mode === "cold") {
      await supabase.from("imap_run_log").update({
        status: "cold",
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - started,
        uidvalidity: Number(state.uidValidity),
        uidnext_observed: Number(state.uidNext),
        error_message: "Cursor no inicializado: no se procesó ningún mensaje histórico.",
      }).eq("id", runId);
      syncSuccess = true;
      resultadoAuditoria = {
        action: "IMAP_SYNC",
        status: "cold",
        severity: "LOW",
        description: "Sincronización IMAP en espera de inicialización del cursor",
        reason: "Cursor no inicializado: no se procesó ningún mensaje histórico",
        metrics: metricasBase({
          uidvalidity: Number(state.uidValidity),
          uidnext_observed: Number(state.uidNext),
        }),
      };
      return json({
        ok: true,
        mode: "cold",
        requiere_aprobacion: true,
        uidvalidity: Number(state.uidValidity),
        uidnext: Number(state.uidNext),
        mensajes_procesados: 0,
      });
    }

    if (!cursor.is_initialized && mode === "incremental" && !dryRun) {
      await supabase.from("imap_run_log").update({
        status: "cold",
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - started,
        uidvalidity: Number(state.uidValidity),
        uidnext_observed: Number(state.uidNext),
        error_message: "Cursor no inicializado: requiere aprobación de un corte histórico.",
      }).eq("id", runId);
      resultadoAuditoria = {
        action: "IMAP_SYNC",
        status: "cold",
        severity: "LOW",
        description: "Sincronización IMAP incremental no ejecutada: cursor sin inicializar",
        reason: "Se requiere aprobación de un corte histórico para inicializar el cursor",
        metrics: metricasBase({
          uidvalidity: Number(state.uidValidity),
          uidnext_observed: Number(state.uidNext),
        }),
      };
      return json({
        ok: false,
        requiere_aprobacion: true,
        reason: "cursor_no_inicializado",
        uidvalidity: Number(state.uidValidity),
        uidnext: Number(state.uidNext),
      }, 409);
    }

    // Los modos históricos ya retornaron arriba: aquí solo llegan
    // cold/incremental/dry_run. Ninguna escritura de cursor ocurre en esta ruta.
    const fromUid = BigInt(cursor.last_processed_uid ?? 0) + 1n;
    // RFC 3501: `UID n:*` siempre incluye el último UID del buzón aunque sea
    // menor que n (p. ej. con cursor en el último mensaje). Se filtra para no
    // volver a presentar como pendiente el último mensaje ya procesado.
    const uids = (await session.searchUid(`UID ${fromUid}:*`))
      .filter((uid) => uid >= fromUid);

    const selected = uids.slice(0, batchSize);
    await supabase.from("imap_run_log").update({
      uidvalidity: Number(state.uidValidity),
      from_uid: selected.length ? Number(selected[0]) : null,
      to_uid: selected.length ? Number(selected[selected.length - 1]) : null,
      uidnext_observed: Number(state.uidNext),
      messages_found: uids.length,
    }).eq("id", runId);

    if (dryRun) {
      await supabase.from("imap_run_log").update({
        status: "ok",
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - started,
      }).eq("id", runId);
      syncSuccess = true;
      resultadoAuditoria = {
        action: "IMAP_SYNC",
        status: "ok",
        severity: "LOW",
        description: "Simulación de sincronización IMAP completada sin procesar mensajes",
        reason: "Ejecución de simulación de solo consulta",
        metrics: metricasBase({
          messages_found: uids.length,
          from_uid: selected.length ? Number(selected[0]) : null,
          to_uid: selected.length ? Number(selected[selected.length - 1]) : null,
          uidvalidity: Number(state.uidValidity),
          uidnext_observed: Number(state.uidNext),
        }),
      };
      return json({
        ok: true,
        dry_run: true,
        requiere_aprobacion: true,
        mensajes_encontrados: uids.length,
        uids_mostrados: selected.map(Number),
      });
    }

    let processed = 0;
    let ticketsCreated = 0;
    let commentsCreated = 0;
    let skipped = 0;
    let errors = 0;
    let attachments = 0;
    let attachmentsDownloaded = 0;
    let attachmentsRejected = 0;
    let blockedMessages = 0;
    let lastAdvancedUid: number | null = null;
    let lastErrorMessage: string | null = null;

    metricasParciales = {
      messages_found: uids.length,
      from_uid: selected.length ? Number(selected[0]) : null,
      to_uid: selected.length ? Number(selected[selected.length - 1]) : null,
      uidvalidity: Number(state.uidValidity),
      uidnext_observed: Number(state.uidNext),
    };

    /**
     * Omite de forma definitiva un mensaje que no puede procesarse (tamaño
     * excedido o MIME inválido): lo registra, deja auditoría y avanza el
     * cursor para no bloquear el resto de la cola en cada ejecución.
     */
    const omitirMensajePermanente = async (
      uid: bigint,
      datos: {
        outcome: string;
        errorStage: string;
        message: string;
        description: string;
        severity: "MEDIUM" | "HIGH";
      },
    ): Promise<void> => {
      await supabase.from("imap_processed_messages").upsert({
        mailbox: MAILBOX,
        uidvalidity: Number(state.uidValidity),
        uid: Number(uid),
        status: "skipped",
        outcome: datos.outcome,
        error_stage: datos.errorStage,
        error_message: datos.message.slice(0, 1000),
        processed_at: new Date().toISOString(),
      }, { onConflict: "mailbox,uidvalidity,uid", ignoreDuplicates: true });

      await registrarEventoAuditoria(supabase, {
        ...ACTOR_SISTEMA,
        action: "IMAP_MESSAGE_REJECTED",
        module: "imap",
        entity_type: "imap_message",
        entity_id: `${Number(state.uidValidity)}:${Number(uid)}`,
        entity_description: datos.description,
        change_reason: datos.message,
        severity: datos.severity,
        additional_data: {
          mailbox: MAILBOX,
          uid: Number(uid),
          uidvalidity: Number(state.uidValidity),
          error_stage: datos.errorStage,
          error_message: datos.message,
          success: false,
          resultado: "rechazado",
        },
      });

      const advancedPermanent = await supabase.rpc("advance_imap_cursor", {
        p_mailbox: MAILBOX,
        p_lock_token: lockToken,
        p_uidvalidity: Number(state.uidValidity),
        p_uid: Number(uid),
      });
      if (advancedPermanent.error || advancedPermanent.data !== true) {
        throw new Error("No se pudo avanzar el cursor IMAP para mensaje omitido");
      }
      lastAdvancedUid = Number(uid);
      skipped += 1;
    };

    for (const uid of selected) {
      let claimedInboundMessageId: string | null = null;
      let crossChannelTicketId: string | null = null;
      try {
        // Preflight de tamaño: evita descargar/parsear mensajes que exceden el
        // límite y que antes tumbaban la ejecución por CPU/memoria.
        const messageSize = await session.fetchSize(uid);
        if (messageSize !== null && messageSize > IMAP_LIMITS.maxMessageBytes) {
          await omitirMensajePermanente(uid, {
            outcome: "oversized_message",
            errorStage: "size_policy",
            message: `El mensaje IMAP excede el tamaño máximo (${messageSize} bytes > ${IMAP_LIMITS.maxMessageBytes} bytes)`,
            description: `Mensaje de correo IMAP rechazado por exceder el tamaño máximo (UID ${Number(uid)})`,
            severity: "HIGH",
          });
          continue;
        }

        let fetched: Awaited<ReturnType<ImapSession["fetchPeek"]>>;
        try {
          fetched = await session.fetchPeek(uid);
        } catch (fetchError) {
          const fetchMessage = sanitizeForLog(
            String(fetchError instanceof Error ? fetchError.message : fetchError),
          );
          // Un literal mayor al tope es un mensaje permanente inválido, no un
          // fallo transitorio de red: se omite y se avanza el cursor.
          if (!fetchMessage.includes("Literal IMAP excede el límite permitido")) throw fetchError;
          await omitirMensajePermanente(uid, {
            outcome: "oversized_message",
            errorStage: "fetch_size_policy",
            message: fetchMessage,
            description: `Mensaje de correo IMAP rechazado por exceder el tamaño máximo (UID ${Number(uid)})`,
            severity: "HIGH",
          });
          continue;
        }

        let email: ReturnType<typeof parseImapEmail>;
        try {
          email = parseImapEmail(fetched.raw);
        } catch (parseError) {
          const parseMessage = sanitizeForLog(
            String(parseError instanceof Error ? parseError.message : parseError),
          );
          // MIME corrupto o demasiado complejo es permanente por mensaje.
          await omitirMensajePermanente(uid, {
            outcome: "parse_error",
            errorStage: "mime_parse",
            message: parseMessage,
            description: `Mensaje de correo IMAP rechazado por contenido MIME inválido (UID ${Number(uid)})`,
            severity: "MEDIUM",
          });
          continue;
        }

        const cleanedEmail = cleanInboundEmailBody(email.textBody || "");
        attachmentsDownloaded += email.attachments.length;

        // Política de adjuntos en correo entrante: un adjunto bloqueado se
        // omite individualmente (nunca se almacena), pero el correo continúa
        // su curso para generar ticket o comentario con un aviso visible y
        // auditoría. Misma conducta que el webhook de Resend.
        let textoMensaje = cleanedEmail.cleanReply;
        let htmlMensaje = email.htmlBody;
        if (email.hadBlockedAttachments) {
          const blockedReasons = JSON.stringify(
            email.blockedAttachmentReasons.map((reason) => ({
              fileName: reason.fileName,
              extension: reason.extension,
              contentType: reason.contentType,
              reason: reason.reason,
            })),
          ).slice(0, 1000);
          blockedMessages += 1;
          attachmentsRejected += Number(email.blockedAttachmentCount ?? 0);

          const aviso = construirAvisoAdjuntosOmitidos(
            email.blockedAttachmentReasons,
            Number(email.blockedAttachmentCount ?? 0),
          );
          if (aviso) {
            textoMensaje = [textoMensaje, aviso].filter(Boolean).join("\n\n");
            const avisoHtml = `<p><em>${escaparHtmlBasico(aviso)}</em></p>`;
            htmlMensaje = htmlMensaje ? `${htmlMensaje}\n${avisoHtml}` : avisoHtml;
          }

          await registrarEventoAuditoria(supabase, {
            ...ACTOR_SISTEMA,
            action: "IMAP_MESSAGE_REJECTED",
            module: "imap",
            entity_type: "imap_attachment",
            entity_id: `${Number(state.uidValidity)}:${Number(uid)}`,
            entity_description: `Adjunto(s) rechazado(s) por política en correo IMAP: ${
              (email.subject || "(sin asunto)").slice(0, 160)
            }`,
            change_reason:
              `Se omitieron ${email.blockedAttachmentCount} adjunto(s) no permitidos por la política de seguridad; el correo continúa`,
            severity: "HIGH",
            additional_data: {
              mailbox: MAILBOX,
              uid: Number(uid),
              uidvalidity: Number(state.uidValidity),
              message_id: email.messageId ?? null,
              subject: (email.subject || "").slice(0, 300) || null,
              sender_email: email.senderEmail ?? null,
              blocked_attachments: Number(email.blockedAttachmentCount ?? 0),
              blocked_attachment_reasons: blockedReasons,
              success: false,
              resultado: "adjunto_omitido",
            },
          });
        }

        const inboundMessageId = buildImapInboundIdentity(
          email.messageId,
          MAILBOX,
          Number(state.uidValidity),
          Number(uid),
        );
        if (!email.senderEmail) {
          await markHistorical(supabase, [uid], state.uidValidity, "sin_remitente");
          skipped += 1;
          const advancedNoSender = await supabase.rpc("advance_imap_cursor", {
            p_mailbox: MAILBOX, p_lock_token: lockToken,
            p_uidvalidity: Number(state.uidValidity), p_uid: Number(uid),
          });
          if (!advancedNoSender.error && advancedNoSender.data === true) {
            lastAdvancedUid = Number(uid);
          }
          continue;
        }

        // Filtro de auto-notificaciones del propio sistema (misma regla que
        // receive-ticket-email): evita que los correos de asignación/acuse
        // enviados desde soporte@komanda.mx hacia el propio buzón generen
        // tickets en bucle. Se marca como omitido y el cursor avanza.
        const systemEmails = (
          Deno.env.get("SYSTEM_EMAILS") ||
          "soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx"
        )
          .split(",")
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean);
        if (systemEmails.includes(email.senderEmail.toLowerCase())) {
          await markHistorical(supabase, [uid], state.uidValidity, "remitente_sistema");
          skipped += 1;
          const advancedSystem = await supabase.rpc("advance_imap_cursor", {
            p_mailbox: MAILBOX, p_lock_token: lockToken,
            p_uidvalidity: Number(state.uidValidity), p_uid: Number(uid),
          });
          if (!advancedSystem.error && advancedSystem.data === true) {
            lastAdvancedUid = Number(uid);
          }
          continue;
        }

        {
          const inboundClaim = await supabase.rpc("claim_inbound_message", {
            p_message_id: inboundMessageId,
            p_channel: "imap",
            p_stale_seconds: 900,
          });
          if (inboundClaim.error) throw new Error(inboundClaim.error.message);
          const claimData = Array.isArray(inboundClaim.data)
            ? inboundClaim.data[0]
            : inboundClaim.data;
          if (!claimData?.claimed) {
            crossChannelTicketId = claimData?.ticket_id ?? null;
            if (crossChannelTicketId && email.attachments.length) {
              attachments += await storeAttachments(
                supabase,
                crossChannelTicketId,
                inboundMessageId,
                email.attachments,
              );
            }
            await supabase.from("imap_processed_messages").upsert({
              mailbox: MAILBOX,
              uidvalidity: Number(state.uidValidity),
              uid: Number(uid),
              message_id: inboundMessageId,
              status: "duplicate",
              outcome: "cross_channel_duplicate",
              ticket_id: claimData?.ticket_id ?? null,
              ticket_comment_id: claimData?.ticket_comment_id ?? null,
              processed_at: new Date().toISOString(),
            }, { onConflict: "mailbox,uidvalidity,uid", ignoreDuplicates: true });
            skipped += 1;
            const duplicateAdvanced = await supabase.rpc("advance_imap_cursor", {
              p_mailbox: MAILBOX, p_lock_token: lockToken,
              p_uidvalidity: Number(state.uidValidity), p_uid: Number(uid),
            });
            if (duplicateAdvanced.error || duplicateAdvanced.data !== true) {
              throw new Error("No se pudo avanzar el cursor IMAP para duplicado");
            }
            lastAdvancedUid = Number(uid);
            continue;
          }
          claimedInboundMessageId = inboundMessageId;
        }

        const result = await supabase.rpc("process_imap_message", {
          p_mailbox: MAILBOX,
          p_uidvalidity: Number(state.uidValidity),
          p_uid: Number(uid),
          p_message: {
            message_id: email.messageId,
            in_reply_to: email.inReplyTo,
            references: email.references,
            sender_email: email.senderEmail,
            sender_name: email.senderName,
            to: email.to,
            cc: email.cc,
            subject: email.subject,
            message_date: email.messageDate,
            text_body: textoMensaje,
            quoted_text: cleanedEmail.quotedText,
            email_id: cleanedEmail.emailId,
            html_body: htmlMensaje,
            size_bytes: email.sizeBytes,
          },
        });
        if (result.error) throw new Error(result.error.message);
        const processedMessage = Array.isArray(result.data) ? result.data[0] : result.data;
        if (processedMessage?.status === "error") throw new Error(processedMessage.error_message || "Error procesando mensaje");
        if (processedMessage?.status === "duplicate") {
          skipped += 1;
          const duplicateTicketId = processedMessage?.ticket_id ?? crossChannelTicketId;
          if (duplicateTicketId && email.attachments.length) {
              attachments += await storeAttachments(
                supabase,
                duplicateTicketId,
                inboundMessageId,
                email.attachments,
              );
          }
        } else {
          processed += 1;
          if (processedMessage?.outcome === "ticket_created") ticketsCreated += 1;
          if (["comment_added", "reopened"].includes(processedMessage?.outcome)) commentsCreated += 1;
          if (processedMessage?.ticket_id && email.attachments.length) {
            attachments += await storeAttachments(
              supabase,
              processedMessage.ticket_id,
              inboundMessageId,
              email.attachments,
            );
          }
        }

        if (claimedInboundMessageId) {
          const completed = await supabase.rpc("complete_inbound_message", {
            p_message_id: claimedInboundMessageId,
            p_channel: "imap",
            p_ticket_id: processedMessage?.ticket_id ?? null,
            p_ticket_comment_id: processedMessage?.ticket_comment_id ?? null,
          });
          if (completed.error || completed.data !== true) {
            throw new Error(
              "No se declaró completo el mensaje: hay adjuntos pendientes (receipts sin metadata_saved) o el claim no pudo completarse",
            );
          }
        }

        const advanced = await supabase.rpc("advance_imap_cursor", {
          p_mailbox: MAILBOX, p_lock_token: lockToken,
          p_uidvalidity: Number(state.uidValidity), p_uid: Number(uid),
        });
        if (advanced.error || advanced.data !== true) throw new Error("No se pudo avanzar el cursor IMAP");
        lastAdvancedUid = Number(uid);
      } catch (error) {
        errors += 1;
        const message = sanitizeForLog(String(error instanceof Error ? error.message : error));
        lastErrorMessage = message;
        await registrarEventoAuditoria(supabase, {
          ...ACTOR_SISTEMA,
          action: "IMAP_MESSAGE_ERROR",
          module: "imap",
          entity_type: "imap_message",
          entity_id: `${Number(state.uidValidity)}:${Number(uid)}`,
          entity_description: `Error al procesar mensaje de correo IMAP (UID ${Number(uid)})`,
          change_reason: message,
          severity: "HIGH",
          additional_data: {
            mailbox: MAILBOX,
            uid: Number(uid),
            uidvalidity: Number(state.uidValidity),
            error_stage: "edge_function",
            error_message: message,
            success: false,
            resultado: "error",
          },
        });
        if (claimedInboundMessageId) {
          await supabase.rpc("fail_inbound_message", {
            p_message_id: claimedInboundMessageId,
            p_channel: "imap",
            p_error: message,
          });
        }
        await supabase.from("imap_processed_messages").update({
          status: "error",
          error_stage: "edge_function",
          error_message: message,
          claimed_at: null,
          processed_at: new Date().toISOString(),
        }).eq("mailbox", MAILBOX).eq("uidvalidity", Number(state.uidValidity)).eq("uid", Number(uid));
        break;
      }
    }

    const status = errors ? "partial" : "ok";
    await supabase.from("imap_run_log").update({
      status,
      finished_at: new Date().toISOString(),
      duration_ms: Date.now() - started,
      messages_processed: processed,
      tickets_created: ticketsCreated,
      comments_created: commentsCreated,
      skipped,
      errors,
      attachments_processed: attachments,
    }).eq("id", runId);
    syncSuccess = errors === 0;
    metricasParciales = {
      ...metricasParciales,
      messages_processed: processed,
      tickets_created: ticketsCreated,
      comments_created: commentsCreated,
      skipped,
      errors,
      attachments_processed: attachments,
      attachments_downloaded: attachmentsDownloaded,
      attachments_rejected: attachmentsRejected,
      blocked_messages: blockedMessages,
      last_processed_uid: lastAdvancedUid,
      error_message: lastErrorMessage,
    };
    resultadoAuditoria = {
      action: errors ? "IMAP_SYNC_FAILED" : "IMAP_SYNC",
      status,
      severity: errors ? "HIGH" : "MEDIUM",
      description: errors
        ? "Sincronización IMAP completada con errores"
        : "Sincronización IMAP completada correctamente",
      reason: errors
        ? (lastErrorMessage ?? "Se presentaron errores al procesar los mensajes")
        : `Se procesaron ${processed} mensaje(s) y se omitieron ${skipped}`,
      metrics: metricasParciales,
    };
    return json({
      ok: !errors,
      status,
      messages_found: uids.length,
      messages_processed: processed,
      tickets_created: ticketsCreated,
      comments_created: commentsCreated,
      skipped,
      errors,
      attachments_processed: attachments,
    }, errors ? 207 : 200);
  } catch (error) {
    const message = sanitizeForLog(String(error instanceof Error ? error.message : error));
    failureReason = message;
    if (runId) {
      await supabase.from("imap_run_log").update({
        status: "error",
        finished_at: new Date().toISOString(),
        duration_ms: Date.now() - started,
        error_message: message,
      }).eq("id", runId);
    }
    resultadoAuditoria = {
      action: "IMAP_SYNC_FAILED",
      status: "error",
      severity: "HIGH",
      description: "La sincronización IMAP falló",
      reason: message,
      metrics: {
        ...metricasParciales,
        errors: Number(metricasParciales.errors ?? 0) + 1,
        error_stage: "ejecucion",
        error_message: message,
        success: false,
        resultado: "error",
        ...(state
          ? {
            uidvalidity: Number(state.uidValidity),
            uidnext_observed: Number(state.uidNext),
          }
          : {}),
      },
    };
    return json({ ok: false, error: "La sincronización IMAP falló" }, 502);
  } finally {
    await session?.logout();
    session?.close();
    try {
      await supabase.rpc("release_imap_sync", {
        p_mailbox: MAILBOX,
        p_lock_token: lockToken,
        p_success: syncSuccess,
        p_error: syncSuccess ? null : (failureReason ?? "Ejecución IMAP incompleta o fallida"),
      });
    } catch {
      // La liberación es una operación de limpieza; no reemplaza el error original.
    }

    if (resultadoAuditoria) {
      let cursorDespues: Record<string, unknown> | null = null;
      try {
        const { data: cursorFinal, error: cursorError } = await supabase
          .from("imap_sync_cursor")
          .select("last_processed_uid, uidvalidity, is_initialized")
          .eq("mailbox", MAILBOX)
          .maybeSingle();
        if (!cursorError && cursorFinal) {
          cursorDespues = resumenCursor(cursorFinal as Record<string, unknown>);
        }
      } catch {
        // La lectura del cursor es informativa para la auditoría; no afecta la ejecución.
      }

      const fallida = resultadoAuditoria.action === "IMAP_SYNC_FAILED";
      await registrarEventoAuditoria(supabase, {
        ...ACTOR_SISTEMA,
        action: resultadoAuditoria.action,
        module: "imap",
        entity_type: "imap_run",
        entity_id: runId,
        entity_description: resultadoAuditoria.description,
        change_reason: resultadoAuditoria.reason,
        severity: resultadoAuditoria.severity,
        additional_data: {
          mode: String(mode),
          trigger,
          status: resultadoAuditoria.status,
          success: !fallida && resultadoAuditoria.metrics.success !== false,
          resultado: fallida ? "error" : (resultadoAuditoria.metrics.resultado ?? "exitoso"),
          duration_ms: Date.now() - started,
          cursor_before: cursorBefore,
          cursor_after: cursorDespues,
          ...resultadoAuditoria.metrics,
        },
      });
    }
  }
}

serve((req) => ejecutar(req));

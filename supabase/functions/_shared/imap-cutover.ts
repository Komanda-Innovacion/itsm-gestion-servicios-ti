export type ImapCutoverMode = "since" | "latest" | "uid" | "recovery";

export interface ImapCutoverRequest {
  mode: ImapCutoverMode;
  cutoffUid: number;
  fromUid: number | null;
  sinceDate: string | null;
  latestLimit: number | null;
}

/**
 * Contrato REAL de la RPC apply_imap_cutover (columnas de su RETURNS TABLE).
 *
 * Es la única autoridad del resultado: la RPC consume y aplica el corte en
 * una sola transacción y valida en PostgreSQL el lock, la discrepancia por
 * modo, el hash del token y los 9 campos vinculados. La Edge Function NO
 * repite la validación con campos derivados: solo confía en este contrato.
 */
export interface ImapCutoverApplyResult {
  authorized: boolean;
  authorization_id: string | null;
  applied: boolean;
  reason: "aplicado" | "no_valida" | "sin_lock" | "sin_discrepancia" | "uidvalidity_cambio";
}

const CUTOVER_MODES = new Set<ImapCutoverMode>(["since", "latest", "uid", "recovery"]);

export function isHistoricalCutoverMode(mode: string): mode is ImapCutoverMode {
  return CUTOVER_MODES.has(mode as ImapCutoverMode);
}

/**
 * Token de aprobación: UUID en formato estricto.
 *
 * El regex rechaza cadenas con forma casi válida (36 guiones, hex recortado,
 * basura de 36 caracteres) ANTES de enviarlas a la RPC, evitando que errores
 * de sintaxis de PostgREST echen el valor de entrada en bitácoras.
 * El parámetro RPC está tipado como uuid, así que el servidor normaliza.
 */
const APPROVAL_TOKEN_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readCutoverToken(headers: Headers): string | null {
  const token = headers.get("x-imap-cutover-token")?.trim() || "";
  return APPROVAL_TOKEN_RE.test(token) ? token : null;
}

export function buildCutoverRequest(
  mode: string,
  body: Record<string, unknown>,
): ImapCutoverRequest | null {
  if (!isHistoricalCutoverMode(mode)) return null;
  const cutoffUid = Number(body.cutoff_uid);
  if (!Number.isSafeInteger(cutoffUid) || cutoffUid <= 0) return null;

  const fromUid = mode === "uid" ? Number(body.from_uid) : null;
  const latestLimit = mode === "latest" ? Number(body.latest) : null;
  const sinceDate = mode === "since" ? String(body.since || "") : null;

  if (mode === "uid"
    && (fromUid === null || !Number.isSafeInteger(fromUid) || fromUid <= 0 || fromUid > cutoffUid)) {
    return null;
  }
  if (mode === "latest"
    && (latestLimit === null || !Number.isSafeInteger(latestLimit) || latestLimit <= 0)) {
    return null;
  }
  if (mode === "since" && !/^\d{4}-\d{2}-\d{2}$/.test(sinceDate || "")) {
    return null;
  }
  if (mode === "recovery" && (body.from_uid !== undefined || body.since !== undefined || body.latest !== undefined)) {
    return null;
  }

  return {
    mode,
    cutoffUid,
    fromUid,
    sinceDate,
    latestLimit,
  };
}

/**
 * Diagnóstico puro del ensayo (dry_run) de un corte histórico.
 *
 * P0-5: el ensayo NO escribe. Esta función es deliberadamente pura (sin
 * cliente, sin efectos): solo describe lo que ocurriría. La Edge la invoca
 * en una ruta sin ninguna escritura en base de datos.
 */
export interface DryRunCutoverDiagnostic {
  ok: true;
  mode: ImapCutoverMode;
  dry_run: true;
  requiere_aprobacion: true;
  uidvalidity: number;
  uidnext: number;
  cutoff_uid: number;
  mensajes_encontrados: number;
  exclusiones_previstas: number[];
  cursor_resultante: number;
  nota: string;
}

export function buildDryRunCutoverDiagnostic(
  request: ImapCutoverRequest,
  uidValidity: number,
  uidNext: number,
  foundUids: bigint[],
  sampleLimit: number,
): DryRunCutoverDiagnostic {
  return {
    ok: true,
    mode: request.mode,
    dry_run: true,
    requiere_aprobacion: true,
    uidvalidity: uidValidity,
    uidnext: uidNext,
    cutoff_uid: request.cutoffUid,
    mensajes_encontrados: foundUids.length,
    exclusiones_previstas: foundUids.slice(0, Math.max(1, sampleLimit)).map(Number),
    cursor_resultante: request.cutoffUid,
    nota:
      "Ensayo sin escrituras: no se consumió ninguna autorización, no se modificó el cursor, "
      + "no se cambió is_initialized ni UIDVALIDITY, no se registraron exclusiones ni receipts.",
  };
}

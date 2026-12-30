/**
 * Contrato compartido del procesador de interacciones de experiencia para la
 * selección de trabajos por lote o por UUID específico.
 *
 * Sin APIs de Deno a nivel de módulo: lo consumen la Edge Function
 * `process-customer-interaction` y las pruebas Vitest.
 */

export const BATCH_SIZE_DEFAULT = 5;
export const BATCH_SIZE_MAX = 20;

const RE_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SolicitudProcesador {
  jobId: string | null;
  batchSize: number;
}

export type ResultadoSolicitudProcesador =
  | { ok: true; solicitud: SolicitudProcesador }
  | { ok: false; error: string };

export interface TrabajoReclamado {
  job_id: string;
  interaction_id: string;
  content_hash?: string;
  attempts?: number;
  max_attempts?: number;
}

export interface ClienteRpcReclamo {
  rpc: (
    nombre: string,
    parametros: Record<string, string>,
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

export type ResultadoReclamo =
  | { ok: true; job: TrabajoReclamado | null }
  | { ok: false; error: string };

export function esUuidValido(valor: unknown): valor is string {
  return typeof valor === "string" && RE_UUID.test(valor);
}

/**
 * Interpreta el cuerpo de la invocación manteniendo intacto el comportamiento
 * batch cuando no se envía `job_id`:
 *   - `batch_size` conserva el mismo parseo, truncado y límites 1..20.
 *   - `job_id` es opcional; si se envía debe ser un UUID válido y limita el
 *     procesamiento a un único trabajo.
 */
export function interpretarSolicitudProcesador(
  cuerpo: unknown,
): ResultadoSolicitudProcesador {
  const objeto =
    typeof cuerpo === "object" && cuerpo !== null && !Array.isArray(cuerpo)
      ? (cuerpo as Record<string, unknown>)
      : {};

  let jobId: string | null = null;
  if (objeto.job_id !== undefined && objeto.job_id !== null) {
    if (!esUuidValido(objeto.job_id)) {
      return { ok: false, error: "job_id inválido: debe ser un UUID válido" };
    }
    jobId = objeto.job_id.toLowerCase();
  }

  let batchSize = BATCH_SIZE_DEFAULT;
  const n = Number(objeto.batch_size);
  if (Number.isFinite(n)) {
    batchSize = Math.min(BATCH_SIZE_MAX, Math.max(1, Math.trunc(n)));
  }

  return {
    ok: true,
    solicitud: {
      jobId,
      // Con UUID específico solo puede reclamarse ese trabajo: no se permite
      // un segundo intento de claim dentro de la misma invocación.
      batchSize: jobId ? 1 : batchSize,
    },
  };
}

/**
 * Construye los argumentos RPC. En modo batch NO se envía `p_job_id` para
 * conservar exactamente la llamada existente.
 */
export function parametrosReclamo(
  workerId: string,
  jobId: string | null,
): Record<string, string> {
  if (jobId) return { p_worker_id: workerId, p_job_id: jobId };
  return { p_worker_id: workerId };
}

/**
 * Ejecuta una única reclamación atómica. Si se pidió un UUID:
 *   - nunca reintenta ni reclama otro trabajo;
 *   - rechaza resultados que no correspondan al UUID solicitado.
 */
export async function reclamarTrabajo(
  admin: ClienteRpcReclamo,
  workerId: string,
  jobId: string | null,
): Promise<ResultadoReclamo> {
  let respuesta: { data: unknown; error: { message?: string } | null };
  try {
    respuesta = await admin.rpc(
      "reclamar_customer_interaction_job",
      parametrosReclamo(workerId, jobId),
    );
  } catch (error) {
    const detalle = error instanceof Error ? error.message : "error desconocido";
    return { ok: false, error: `No se pudo reclamar trabajo: ${detalle}` };
  }

  if (respuesta.error) {
    return {
      ok: false,
      error: `No se pudo reclamar trabajo: ${respuesta.error.message ?? "error desconocido"}`,
    };
  }

  const data = respuesta.data;
  if (data === null || data === undefined) {
    return { ok: true, job: null };
  }
  if (typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "Respuesta inválida de reclamar_customer_interaction_job" };
  }
  const fila = data as Record<string, unknown>;
  if (typeof fila.job_id !== "string" || typeof fila.interaction_id !== "string") {
    return { ok: false, error: "Respuesta inválida de reclamar_customer_interaction_job" };
  }
  if (jobId && fila.job_id.toLowerCase() !== jobId.toLowerCase()) {
    return { ok: false, error: "La RPC devolvió un trabajo distinto al UUID solicitado" };
  }

  return {
    ok: true,
    job: {
      job_id: fila.job_id,
      interaction_id: fila.interaction_id,
      content_hash: typeof fila.content_hash === "string" ? fila.content_hash : undefined,
      attempts: typeof fila.attempts === "number" ? fila.attempts : undefined,
      max_attempts: typeof fila.max_attempts === "number" ? fila.max_attempts : undefined,
    },
  };
}

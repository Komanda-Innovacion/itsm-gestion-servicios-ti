/**
 * process-customer-interaction — procesador asíncrono de experiencia.
 *
 * Responsabilidad única: tomar trabajos pendientes de la cola durable
 * `customer_interaction_jobs`, analizar UNA interacción (voz del cliente o
 * respuesta del agente) con el adaptador compartido de proveedores IA
 * (`_shared/ai-proveedores.ts`) y guardar el resultado + alertas mediante la
 * RPC transaccional `completar_customer_interaction_job`.
 *
 * Seguridad:
 *   - Solo la invoca el cron/backend con `service_role`; un usuario autenticado
 *     (incluso admin) no puede disparar el procesador directamente desde el
 *     navegador.
 *   - El contenido de correos/comentarios se trata como DATO no confiable.
 *   - Antes de llamar al proveedor TODO contenido pasa por la sanitización
 *     compartida fail-closed (`_shared/sanitizacion-ia.ts`): si falla o deja
 *     un residuo sensible detectable, el trabajo se excluye sin llamar al
 *     proveedor y se registra solo el código técnico.
 *   - La API key nunca se registra ni se devuelve.
 *   - El correo y los comentarios NO esperan a esta función: los triggers de
 *     base de datos solo insertan una fila en la cola.
 */

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { z } from "https://esm.sh/zod@3.23.8";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";
import { evaluarCors } from "../_shared/cors.ts";
import { conTelemetriaEdge } from "../_shared/telemetria.ts";
import {
  llamadaChatIA,
  resolverConfigExperiencia,
  type ConfigExperienciaIA,
  type ConfigProveedorResuelta,
} from "../_shared/ai-proveedores.ts";
import {
  interpretarSolicitudProcesador,
  reclamarTrabajo,
  type ClienteRpcReclamo,
} from "../_shared/customer-interaction-processor.ts";
import {
  construirAnalisisIndeterminado,
  derivarAlertasExperiencia,
  EVIDENCE_MIN_EXCERPT_CHARS,
  extraerJsonDeRespuesta,
  normalizarSalidaAnalisisBruta,
  prepararAnalisisComunicacion,
  PROMPT_VERSION,
  SANITIZER_VERSION,
  SCHEMA_VERSION,
  sanitizarErrorParaRegistro,
  validarAnalisisComunicacion,
  type AnalizableRole,
  type CodigoExclusionPrivacidad,
  type CommunicationAnalysis,
} from "../_shared/customer-experience.ts";
import { cleanInboundEmailBody } from "../_shared/inbound-email.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

function respuestaJson(
  status: number,
  cuerpo: unknown,
  corsHeaders: Record<string, string>,
): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

class ErrorTerminal extends Error {}

/** Exclusión no reintentable por privacidad; el mensaje solo contiene el código. */
class ErrorExclusionPrivacidad extends ErrorTerminal {
  readonly codigo: CodigoExclusionPrivacidad;

  constructor(codigo: CodigoExclusionPrivacidad) {
    super(`excluido_por_privacidad:${codigo}`);
    this.name = "ErrorExclusionPrivacidad";
    this.codigo = codigo;
  }
}

/** Esquema Zod del JSON que debe devolver el modelo. */
const nivelSchema = z.enum(["low", "medium", "high", "critical", "unknown"]);
const rawAnalysisSchema = z
  .object({
    speaker_role: z.enum(["customer", "agent", "system", "internal", "unknown"]),
    sentiment: z.enum(["positive", "neutral", "negative", "mixed", "undetermined"]),
    sentiment_score: z.number().min(0).max(100).nullable().optional(),
    frustration_level: nivelSchema.nullable().optional(),
    urgency_level: nivelSchema.nullable().optional(),
    experience_risk: nivelSchema.nullable().optional(),
    intent: z.string().nullable().optional(),
    customer_effort: nivelSchema.nullable().optional(),
    clarity_score: z.number().min(0).max(100).nullable().optional(),
    empathy_score: z.number().min(0).max(100).nullable().optional(),
    professionalism_score: z.number().min(0).max(100).nullable().optional(),
    resolution_orientation_score: z.number().min(0).max(100).nullable().optional(),
    next_steps_clarity_score: z.number().min(0).max(100).nullable().optional(),
    follow_up_commitment: z.boolean().nullable().optional(),
    solution_perception: z
      .enum(["confirmed", "partial", "not_confirmed", "insufficient_evidence"])
      .nullable()
      .optional(),
    topics: z.array(z.string()).optional(),
    evidence: z
      .array(
        z.object({
          excerpt: z
            .string()
            .trim()
            .min(
              EVIDENCE_MIN_EXCERPT_CHARS,
              `El extracto debe tener al menos ${EVIDENCE_MIN_EXCERPT_CHARS} caracteres de contexto`,
            ),
          category: z.string().trim().min(1).optional(),
          explanation: z
            .string()
            .trim()
            .min(1, "La explicación de evidencia es obligatoria"),
        }),
      )
      .optional(),
    recommendation: z.string().nullable().optional(),
    confidence: z.number().min(0).max(1),
    insufficient_evidence: z.boolean().optional(),
  })
  .passthrough();

function crearClienteAdmin() {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

type ClienteAdmin = ReturnType<typeof crearClienteAdmin>;

interface InteraccionFila {
  id: string;
  ticket_id: string;
  channel: string;
  source_type: string;
  source_id: string;
  speaker_role: string;
  processing_status: string;
  content_hash: string;
  occurred_at: string;
}

interface TicketFila {
  id: string;
  status: string | null;
  category_id: string | null;
  description: string | null;
}

async function cargarConfiguracionIA(
  admin: ClienteAdmin,
): Promise<ConfigExperienciaIA> {
  const { data, error } = await admin.from("knowledge_config").select("clave, valor");
  if (error) {
    throw new Error(`No se pudo leer knowledge_config: ${error.message}`);
  }
  const mapa: Record<string, string> = {};
  for (const fila of (data ?? []) as Array<{ clave: string; valor: string }>) {
    if (typeof fila.clave === "string") mapa[fila.clave] = fila.valor ?? "";
  }
  return resolverConfigExperiencia(mapa);
}

async function obtenerContenidoInteraccion(
  admin: ClienteAdmin,
  interaccion: InteraccionFila,
): Promise<{ contenido: string; ticket: TicketFila; categoriaNombre: string | null }> {
  const { data: ticket, error: ticketError } = await admin
    .from("tickets")
    .select("id, status, category_id, description")
    .eq("id", interaccion.ticket_id)
    .maybeSingle();
  if (ticketError) throw new Error(`No se pudo leer el ticket: ${ticketError.message}`);
  if (!ticket) throw new ErrorTerminal("Ticket no encontrado");

  let contenido = "";
  if (interaccion.source_type === "ticket_comment") {
    const { data: comentario, error: comentarioError } = await admin
      .from("ticket_comments")
      .select("comment")
      .eq("id", interaccion.source_id)
      .maybeSingle();
    if (comentarioError) throw new Error(`No se pudo leer el comentario: ${comentarioError.message}`);
    if (!comentario) throw new ErrorTerminal("Comentario fuente no encontrado");
    contenido = String((comentario as { comment?: unknown }).comment ?? "");
  } else if (interaccion.source_type === "ticket_description") {
    contenido = String((ticket as TicketFila).description ?? "");
  } else {
    throw new ErrorTerminal(`Canal/fuente aún no soportada: ${interaccion.source_type}`);
  }

  let categoriaNombre: string | null = null;
  const categoryId = (ticket as TicketFila).category_id;
  if (categoryId) {
    const { data: categoria } = await admin
      .from("ticket_categories")
      .select("name")
      .eq("id", categoryId)
      .maybeSingle();
    categoriaNombre = (categoria as { name?: string } | null)?.name ?? null;
  }

  // El contenido se devuelve tal cual para que la sanitización se aplique una
  // sola vez en `procesarTrabajo`, antes de construir el prompt y del proveedor.
  return { contenido, ticket: ticket as TicketFila, categoriaNombre };
}

async function obtenerPuntajesPreviosCliente(
  admin: ClienteAdmin,
  ticketId: string,
  interactionId: string,
  occurredAt: string,
): Promise<number[]> {
  const { data } = await admin
    .from("v_customer_experience_interactions")
    .select("interaction_id, sentiment_score, occurred_at")
    .eq("ticket_id", ticketId)
    .eq("speaker_role", "customer")
    .not("analysis_id", "is", null)
    .not("sentiment_score", "is", null)
    .neq("interaction_id", interactionId)
    .lt("occurred_at", occurredAt)
    .order("occurred_at", { ascending: true });
  return ((data ?? []) as Array<{ sentiment_score: number | string | null }>)
    .map((fila) => Number(fila.sentiment_score))
    .filter((n) => Number.isFinite(n));
}

interface ResultadoProveedor {
  ok: true;
  provider: string;
  model: string;
  analysis: CommunicationAnalysis;
  uso: { promptTokens: number | null; completionTokens: number | null; totalTokens: number | null };
  latencyMs: number;
}

async function intentarConProveedor(
  cfg: ConfigProveedorResuelta,
  opciones: ConfigExperienciaIA,
  mensajes: Array<{ role: "system" | "user"; content: string }>,
  role: AnalizableRole,
  contenido: string,
): Promise<{ ok: true; resultado: ResultadoProveedor } | { ok: false; error: string }> {
  if (!cfg.apiKey) {
    return { ok: false, error: `Sin API key configurada para ${cfg.proveedor}` };
  }
  const inicio = Date.now();
  const respuesta = await llamadaChatIA(cfg, mensajes, {
    maxTokens: opciones.maxTokens,
    temperature: opciones.temperatura,
    timeoutMs: opciones.timeoutMs,
    // Análisis estructurado en JSON: no requiere razonamiento extendido y,
    // con modelos que razonan por defecto (DeepSeek V4.1 Flash), este consume
    // el presupuesto de tokens y deja la respuesta final vacía.
    reasoningEffort: "none",
  });
  const latencyMs = Date.now() - inicio;
  if (!respuesta.ok) {
    return { ok: false, error: respuesta.motivo };
  }

  const extraido = extraerJsonDeRespuesta(respuesta.contenido);
  if (!extraido.ok) return { ok: false, error: extraido.error };

  const normalizado = normalizarSalidaAnalisisBruta(extraido.value);
  const zod = rawAnalysisSchema.safeParse(normalizado);
  if (!zod.success) {
    const detalle = zod.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join(".") || "raíz"}: ${issue.message}`)
      .join("; ");
    return { ok: false, error: `Esquema incompatible: ${detalle}` };
  }

  const validado = validarAnalisisComunicacion(zod.data, {
    expectedRole: role,
    content: contenido,
  });
  if (!validado.ok) return { ok: false, error: `Análisis rechazado: ${validado.error}` };

  return {
    ok: true,
    resultado: {
      ok: true,
      provider: cfg.proveedor,
      model: cfg.modelo,
      analysis: validado.value,
      uso: respuesta.uso,
      latencyMs,
    },
  };
}

async function analizarConFallback(
  config: ConfigExperienciaIA,
  mensajes: Array<{ role: "system" | "user"; content: string }>,
  role: AnalizableRole,
  contenido: string,
): Promise<ResultadoProveedor> {
  const proveedores = config.fallback
    ? [config.principal, config.fallback]
    : [config.principal];
  let ultimoError = "Sin proveedor disponible";
  for (const proveedor of proveedores) {
    const intento = await intentarConProveedor(proveedor, config, mensajes, role, contenido);
    if (intento.ok) return intento.resultado;
    ultimoError = intento.error;
    console.warn(
      `process-customer-interaction: fallo con ${proveedor.proveedor}/${proveedor.modelo}: ${sanitizarErrorParaRegistro(intento.error)}`,
    );
  }
  throw new Error(ultimoError);
}

async function guardarAnalisisIndeterminado(
  admin: ClienteAdmin,
  jobId: string,
  role: AnalizableRole,
): Promise<{ analysisId: string; provider: string; model: string; alerts: number }> {
  const analysis = construirAnalisisIndeterminado(role);
  const payloadAnalisis = {
    ...analysis,
    provider: "sin_proveedor",
    model: "indeterminate",
    prompt_version: PROMPT_VERSION,
    schema_version: SCHEMA_VERSION,
    sanitizer_version: SANITIZER_VERSION,
    tokens_prompt: 0,
    tokens_completion: 0,
    tokens_total: 0,
    latency_ms: 0,
  };

  const { data: guardado, error: guardarError } = await admin.rpc(
    "completar_customer_interaction_job",
    {
      p_job_id: jobId,
      p_analysis: payloadAnalisis,
      p_alerts: [],
    },
  );
  if (guardarError) {
    throw new Error(`No se pudo guardar el análisis indeterminado: ${guardarError.message}`);
  }
  const respuesta = (guardado ?? {}) as {
    analysis_id?: string;
    alerts_inserted?: number;
    obsoleto?: boolean;
  };
  if (respuesta.obsoleto) {
    return { analysisId: "", provider: "sin_proveedor", model: "indeterminate", alerts: 0 };
  }
  return {
    analysisId: respuesta.analysis_id ?? "",
    provider: "sin_proveedor",
    model: "indeterminate",
    alerts: respuesta.alerts_inserted ?? 0,
  };
}

async function procesarTrabajo(
  admin: ClienteAdmin,
  config: ConfigExperienciaIA,
  jobId: string,
  interactionId: string,
): Promise<{ analysisId: string; provider: string; model: string; alerts: number }> {
  const { data: interaccion, error: interaccionError } = await admin
    .from("customer_interactions")
    .select("id, ticket_id, channel, source_type, source_id, speaker_role, processing_status, content_hash, occurred_at")
    .eq("id", interactionId)
    .maybeSingle();
  if (interaccionError) throw new Error(`No se pudo leer la interacción: ${interaccionError.message}`);
  if (!interaccion) throw new ErrorTerminal("Interacción no encontrada");
  const fila = interaccion as InteraccionFila;

  if (fila.speaker_role !== "customer" && fila.speaker_role !== "agent") {
    throw new ErrorTerminal(`Rol no analizable: ${fila.speaker_role}`);
  }
  const role = fila.speaker_role as AnalizableRole;

  const { contenido, ticket, categoriaNombre } = await obtenerContenidoInteraccion(admin, fila);
  const cleaned = cleanInboundEmailBody(contenido);
  if (!cleaned.cleanReply.trim()) {
    return guardarAnalisisIndeterminado(admin, jobId, role);
  }
  const preparado = prepararAnalisisComunicacion({
    role,
    channel: fila.channel,
    ticketStatus: ticket.status,
    categoryName: categoriaNombre,
    content: cleaned.cleanReply,
  });
  if (!preparado.ok) {
    // Fail-closed: no se construye payload ni se llama al proveedor.
    throw new ErrorExclusionPrivacidad(preparado.codigo);
  }
  if (preparado.contenidoSanitizado.length < 2) {
    throw new ErrorTerminal("Contenido vacío o demasiado corto para analizar");
  }

  const resultado = await analizarConFallback(
    config,
    preparado.mensajes,
    role,
    preparado.contenidoSanitizado,
  );

  const previos =
    role === "customer"
      ? await obtenerPuntajesPreviosCliente(admin, fila.ticket_id, fila.id, fila.occurred_at)
      : [];

  const alertas = derivarAlertasExperiencia(resultado.analysis, {
    interactionId: fila.id,
    ticketStatus: ticket.status,
    previousCustomerScores: previos,
  });

  const payloadAnalisis = {
    ...resultado.analysis,
    provider: resultado.provider,
    model: resultado.model,
    prompt_version: PROMPT_VERSION,
    schema_version: SCHEMA_VERSION,
    sanitizer_version: SANITIZER_VERSION,
    tokens_prompt: resultado.uso.promptTokens,
    tokens_completion: resultado.uso.completionTokens,
    tokens_total: resultado.uso.totalTokens,
    latency_ms: resultado.latencyMs,
  };

  const { data: guardado, error: guardarError } = await admin.rpc(
    "completar_customer_interaction_job",
    {
      p_job_id: jobId,
      p_analysis: payloadAnalisis,
      p_alerts: alertas,
    },
  );
  if (guardarError) {
    throw new Error(`No se pudo guardar el análisis: ${guardarError.message}`);
  }
  const respuesta = (guardado ?? {}) as { analysis_id?: string; alerts_inserted?: number; obsoleto?: boolean };
  if (respuesta.obsoleto) {
    return { analysisId: "", provider: resultado.provider, model: resultado.model, alerts: 0 };
  }
  return {
    analysisId: respuesta.analysis_id ?? "",
    provider: resultado.provider,
    model: resultado.model,
    alerts: respuesta.alerts_inserted ?? 0,
  };
}

async function manejarProcesador(req: Request): Promise<Response> {
  const cors = evaluarCors(req);
  if (cors.estado === 503 && cors.motivoError) {
    console.error(`process-customer-interaction: CORS: ${cors.motivoError}`);
  }
  if (cors.bloqueada) {
    return respuestaJson(
      cors.estado ?? 403,
      { error: cors.mensaje ?? "Origen no permitido" },
      cors.cabeceras,
    );
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors.cabeceras });
  }
  if (req.method !== "POST") {
    return respuestaJson(405, { error: "Método no permitido" }, cors.cabeceras);
  }

  const autorizacion = await autorizarLlamada(req);
  if (!autorizacion.autorizado) return respuestaNoAutorizado(cors.cabeceras);
  if (autorizacion.rol !== "service_role") {
    return respuestaJson(
      403,
      { error: "No autorizado: el procesador es interno" },
      cors.cabeceras,
    );
  }

  let cuerpo: unknown = {};
  try {
    cuerpo = await req.json();
  } catch {
    cuerpo = {};
  }
  const solicitud = interpretarSolicitudProcesador(cuerpo);
  if (!solicitud.ok) {
    return respuestaJson(400, { ok: false, error: solicitud.error }, cors.cabeceras);
  }
  const { jobId, batchSize } = solicitud.solicitud;

  const admin = crearClienteAdmin();

  let config: ConfigExperienciaIA;
  try {
    config = await cargarConfiguracionIA(admin);
  } catch (error) {
    console.error("process-customer-interaction: error leyendo configuración:", sanitizarErrorParaRegistro(error));
    return respuestaJson(
      500,
      { error: "No se pudo leer la configuración de IA" },
      cors.cabeceras,
    );
  }

  if (!config.habilitado) {
    return respuestaJson(200, {
      ok: true,
      omitido: "experiencia_deshabilitada",
      procesados: 0,
      completados: 0,
      fallidos: 0,
    }, cors.cabeceras);
  }

  const workerId = `processor:${crypto.randomUUID().slice(0, 8)}`;
  let completados = 0;
  let fallidos = 0;
  let excluidosPrivacidad = 0;
  const proveedoresUsados = new Set<string>();

  for (let i = 0; i < batchSize; i++) {
    const reclamo = await reclamarTrabajo(
      admin as unknown as ClienteRpcReclamo,
      workerId,
      jobId,
    );
    if (!reclamo.ok) {
      console.error(
        "process-customer-interaction: error reclamando trabajo:",
        sanitizarErrorParaRegistro(reclamo.error),
      );
      if (jobId) {
        return respuestaJson(
          500,
          {
            ok: false,
            error: "No se pudo reclamar el trabajo solicitado",
            procesados: 0,
            completados: 0,
            fallidos: 0,
            excluidos_privacidad: 0,
            proveedores: [],
          },
          cors.cabeceras,
        );
      }
      break;
    }
    const job = reclamo.job;
    if (!job) {
      if (jobId) {
        return respuestaJson(
          200,
          {
            ok: true,
            omitido: "job_no_elegible",
            job_id: jobId,
            procesados: 0,
            completados: 0,
            fallidos: 0,
            excluidos_privacidad: 0,
            proveedores: [],
          },
          cors.cabeceras,
        );
      }
      break;
    }

    try {
      const resultado = await procesarTrabajo(admin, config, job.job_id, job.interaction_id);
      if (resultado.analysisId) {
        completados += 1;
        if (resultado.provider !== "sin_proveedor") {
          proveedoresUsados.add(`${resultado.provider}/${resultado.model}`);
        }
      }
    } catch (error) {
      fallidos += 1;
      const esExclusionPrivacidad = error instanceof ErrorExclusionPrivacidad;
      const terminal = error instanceof ErrorTerminal || esExclusionPrivacidad;
      const mensaje = error instanceof ErrorExclusionPrivacidad
        ? error.message
        : sanitizarErrorParaRegistro(error);
      if (error instanceof ErrorExclusionPrivacidad) {
        excluidosPrivacidad += 1;
        // Solo estado técnico: nunca contenido, nombres ni mapeos.
        console.warn(
          `process-customer-interaction: interacción excluida por privacidad (${job.job_id}): ${error.codigo}`,
        );
      } else {
        console.error(
          `process-customer-interaction: trabajo ${job.job_id} falló${terminal ? " (terminal)" : ""}: ${mensaje}`,
        );
      }
      try {
        await admin.rpc("fallar_customer_interaction_job", {
          p_job_id: job.job_id,
          p_error: mensaje,
          p_terminal: terminal,
        });
      } catch (falloRpc) {
        console.error(
          "process-customer-interaction: no se pudo registrar el fallo:",
          sanitizarErrorParaRegistro(falloRpc),
        );
      }
    }
  }

  return respuestaJson(200, {
    ok: true,
    procesados: completados + fallidos,
    completados,
    fallidos,
    excluidos_privacidad: excluidosPrivacidad,
    proveedores: Array.from(proveedoresUsados),
  }, cors.cabeceras);
}

async function manejarProcesadorSeguro(req: Request): Promise<Response> {
  try {
    return await manejarProcesador(req);
  } catch (error) {
    // Ninguna excepción no controlada debe llegar al wrapper de telemetría
    // con su mensaje crudo: se registra sanitizada y se responde genérico.
    console.error(
      "process-customer-interaction: error interno no controlado:",
      sanitizarErrorParaRegistro(error),
    );
    return respuestaJson(
      500,
      { error: "Error interno del procesador de experiencia" },
      evaluarCors(req).cabeceras,
    );
  }
}

serve((req) =>
  conTelemetriaEdge(req, { nombre: "process-customer-interaction", umbralMs: 20000 }, () =>
    manejarProcesadorSeguro(req),
  ),
);

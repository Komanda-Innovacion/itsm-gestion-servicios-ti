/**
 * eos-ai — Asistente de IA del módulo EOS (Fase 5).
 *
 * Acciones (POST JSON, requiere JWT de usuario autenticado):
 *  - { accion: "resumen_l10", minutaId }  → resumen + acuerdos / issues / to-dos.
 *  - { accion: "causa_raiz", issueId? | issue? } → causas raíz y siguientes pasos.
 *  - { accion: "borrador_vto", notas }    → borrador estructurado del V/TO.
 *
 * Reutiliza la configuración de proveedores IA del proyecto
 * (`knowledge_config` + `_shared/ai-proveedores.ts`) igual que `ai-chat`.
 * La API key nunca se devuelve al cliente ni se registra en logs.
 *
 * Es una función de solo lectura: no inserta ni actualiza registros.
 */

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { autorizarLlamada, respuestaNoAutorizado } from "../_shared/edge-auth.ts";
import { conTelemetriaEdge } from "../_shared/telemetria.ts";
import {
  llamadaChatIA,
  mensajeSinApiKey,
  resolverProveedorIA,
  type ConfigProveedorResuelta,
  type MensajeIA,
} from "../_shared/ai-proveedores.ts";
import {
  construirMensajesBorradorVto,
  construirMensajesCausaRaiz,
  construirMensajesResumenL10,
  extraerJson,
  normalizarBorradorVto,
  normalizarCausaRaiz,
  normalizarResumenL10,
  validarPayloadEosIa,
  type ContextoResumenL10,
  type IssueEosIa,
} from "../_shared/eos-ai.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ALLOWED_ORIGIN = Deno.env.get("ALLOWED_ORIGIN") || "*";

const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function respuestaJson(status: number, cuerpo: unknown): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function numeroConfig(valor: string | undefined, porDefecto: number, minimo: number, maximo: number): number {
  const numero = Number.parseFloat(valor ?? "");
  if (!Number.isFinite(numero)) return porDefecto;
  return Math.min(maximo, Math.max(minimo, numero));
}

function textoOHora(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor.trim();
  return limpio.length > 0 ? limpio : null;
}

interface OpcionesIA {
  cfg: ConfigProveedorResuelta;
  temperature: number;
  topP: number;
  maxTokens: number;
}

async function cargarOpcionesIA(
  supabaseAdmin: ReturnType<typeof createClient>,
): Promise<OpcionesIA> {
  const { data, error } = await supabaseAdmin.from("knowledge_config").select("clave, valor");
  if (error) {
    console.error("eos-ai: error leyendo knowledge_config:", error.message);
  }
  const configMap: Record<string, string> = {};
  for (const fila of (data ?? []) as Array<{ clave: string; valor: string }>) {
    if (typeof fila.clave === "string") configMap[fila.clave] = fila.valor ?? "";
  }
  return {
    cfg: resolverProveedorIA(configMap, "asistente"),
    temperature: numeroConfig(configMap.temperatura, 0.3, 0, 1),
    topP: numeroConfig(configMap.top_p, 0.9, 0, 1),
    maxTokens: Math.round(numeroConfig(configMap.max_tokens, 2048, 256, 4096)),
  };
}

async function ejecutarModelo(
  opciones: OpcionesIA,
  mensajes: MensajeIA[],
): Promise<{ ok: true; contenido: string; uso: unknown } | { ok: false; status: number; error: string }> {
  if (!opciones.cfg.apiKey) {
    return { ok: false, status: 500, error: mensajeSinApiKey(opciones.cfg.proveedor) };
  }
  const resultado = await llamadaChatIA(opciones.cfg, mensajes, {
    maxTokens: opciones.maxTokens,
    temperature: opciones.temperature,
    topP: opciones.topP,
    timeoutMs: 45_000,
  });
  if (!resultado.ok) {
    console.error(`eos-ai: fallo del proveedor ${opciones.cfg.proveedor}/${opciones.cfg.modelo}:`, resultado.motivo);
    return { ok: false, status: 502, error: `No se pudo obtener respuesta de la IA: ${resultado.motivo}` };
  }
  return { ok: true, contenido: resultado.contenido, uso: resultado.uso };
}

async function cargarContextoL10(
  supabaseAdmin: ReturnType<typeof createClient>,
  minutaId: string,
): Promise<ContextoResumenL10 | null> {
  const { data: minuta, error: errorMinuta } = await supabaseAdmin
    .from("meeting_minutes")
    .select("id, title, date, status, summary, decisions, notes")
    .eq("id", minutaId)
    .maybeSingle();

  if (errorMinuta) throw new Error(`No se pudo leer la minuta: ${errorMinuta.message}`);
  if (!minuta) return null;

  const [asistentesRes, accionesRes, issuesRes] = await Promise.all([
    supabaseAdmin
      .from("meeting_attendees")
      .select("user_id, guest_name, role, status")
      .eq("meeting_id", minutaId),
    supabaseAdmin
      .from("meeting_action_items")
      .select("description, assigned_to, guest_assigned_to, deadline, status, acuerdo_id")
      .eq("meeting_id", minutaId)
      .order("created_at", { ascending: true }),
    supabaseAdmin
      .from("eos_issues")
      .select("titulo, descripcion, prioridad, estado, acuerdo_id")
      .eq("meeting_id", minutaId)
      .order("created_at", { ascending: true }),
  ]);

  if (asistentesRes.error) console.error("eos-ai: error asistentes:", asistentesRes.error.message);
  if (accionesRes.error) console.error("eos-ai: error to-dos:", accionesRes.error.message);
  if (issuesRes.error) console.error("eos-ai: error issues:", issuesRes.error.message);

  const asistentesRows = (asistentesRes.data ?? []) as Array<Record<string, unknown>>;
  const accionesRows = (accionesRes.data ?? []) as Array<Record<string, unknown>>;
  const issuesRows = (issuesRes.data ?? []) as Array<Record<string, unknown>>;

  const perfilIds = new Set<string>();
  for (const fila of asistentesRows) {
    if (typeof fila.user_id === "string" && fila.user_id) perfilIds.add(fila.user_id);
  }
  for (const fila of accionesRows) {
    if (typeof fila.assigned_to === "string" && fila.assigned_to) perfilIds.add(fila.assigned_to);
  }

  const nombresPorId = new Map<string, string>();
  if (perfilIds.size > 0) {
    const { data: perfiles, error: errorPerfiles } = await supabaseAdmin
      .from("profiles")
      .select("id, full_name, username")
      .in("id", Array.from(perfilIds));
    if (errorPerfiles) console.error("eos-ai: error perfiles:", errorPerfiles.message);
    for (const perfil of (perfiles ?? []) as Array<Record<string, unknown>>) {
      const id = typeof perfil.id === "string" ? perfil.id : "";
      const nombre = textoOHora(perfil.full_name) ?? textoOHora(perfil.username);
      if (id && nombre) nombresPorId.set(id, nombre);
    }
  }

  const acuerdoIds = new Set<string>();
  for (const fila of accionesRows) {
    if (typeof fila.acuerdo_id === "string" && fila.acuerdo_id) acuerdoIds.add(fila.acuerdo_id);
  }
  for (const fila of issuesRows) {
    if (typeof fila.acuerdo_id === "string" && fila.acuerdo_id) acuerdoIds.add(fila.acuerdo_id);
  }

  let acuerdos: ContextoResumenL10["acuerdos"] = [];
  if (acuerdoIds.size > 0) {
    const { data: acuerdosData, error: errorAcuerdos } = await supabaseAdmin
      .from("acuerdos")
      .select("id, folio, titulo, estado")
      .in("id", Array.from(acuerdoIds));
    if (errorAcuerdos) console.error("eos-ai: error acuerdos:", errorAcuerdos.message);
    acuerdos = ((acuerdosData ?? []) as Array<Record<string, unknown>>).map((fila) => ({
      folio: textoOHora(fila.folio),
      titulo: textoOHora(fila.titulo) ?? "Acuerdo sin título",
      estado: textoOHora(fila.estado),
    }));
  }

  const asistentes = asistentesRows
    .map((fila) => {
      const userId = typeof fila.user_id === "string" ? fila.user_id : "";
      return textoOHora(fila.guest_name) ?? (userId ? nombresPorId.get(userId) ?? "Usuario" : "Invitado");
    })
    .filter((nombre) => nombre.length > 0);

  return {
    minuta: {
      id: String(minuta.id),
      titulo: textoOHora(minuta.title) ?? "Minuta sin título",
      fecha: textoOHora(minuta.date),
      estado: textoOHora(minuta.status),
      resumen: textoOHora(minuta.summary),
      decisiones: textoOHora(minuta.decisions),
      notas: textoOHora(minuta.notes),
    },
    asistentes,
    to_dos: accionesRows.map((fila) => {
      const assignedTo = typeof fila.assigned_to === "string" ? fila.assigned_to : "";
      return {
        descripcion: textoOHora(fila.description) ?? "To-Do sin descripción",
        responsable:
          textoOHora(fila.guest_assigned_to) ?? (assignedTo ? nombresPorId.get(assignedTo) ?? "Usuario" : null),
        fecha_limite: textoOHora(fila.deadline),
        estado: textoOHora(fila.status),
      };
    }),
    issues: issuesRows.map((fila) => ({
      titulo: textoOHora(fila.titulo) ?? "Issue sin título",
      descripcion: textoOHora(fila.descripcion),
      prioridad: textoOHora(fila.prioridad),
      estado: textoOHora(fila.estado),
    })),
    acuerdos,
  };
}

async function cargarIssue(
  supabaseAdmin: ReturnType<typeof createClient>,
  issueId: string,
): Promise<IssueEosIa | null> {
  const { data, error } = await supabaseAdmin
    .from("eos_issues")
    .select("id, titulo, descripcion, prioridad, estado, causa_raiz")
    .eq("id", issueId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el Issue: ${error.message}`);
  if (!data) return null;
  return {
    id: String(data.id),
    titulo: textoOHora(data.titulo) ?? "Issue sin título",
    descripcion: textoOHora(data.descripcion),
    prioridad: textoOHora(data.prioridad),
    estado: textoOHora(data.estado),
    causa_raiz: textoOHora(data.causa_raiz),
  };
}

async function manejarEosIa(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return respuestaJson(405, { error: "Método no permitido. Usa POST." });
  }

  try {
    const autorizacion = await autorizarLlamada(req);
    if (!autorizacion.autorizado) {
      return respuestaNoAutorizado(corsHeaders);
    }

    let cuerpo: unknown;
    try {
      cuerpo = await req.json();
    } catch {
      return respuestaJson(400, { error: "El cuerpo de la solicitud no es JSON válido." });
    }

    const validacion = validarPayloadEosIa(cuerpo);
    if (!validacion.ok || !validacion.payload) {
      return respuestaJson(400, { error: validacion.error ?? "Solicitud inválida." });
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const opciones = await cargarOpcionesIA(supabaseAdmin);
    const payload = validacion.payload;

    if (payload.accion === "resumen_l10") {
      const contexto = await cargarContextoL10(supabaseAdmin, payload.minutaId);
      if (!contexto) {
        return respuestaJson(404, { error: "No se encontró la minuta indicada." });
      }
      const ejecucion = await ejecutarModelo(
        opciones,
        construirMensajesResumenL10(contexto),
      );
      if (!ejecucion.ok) return respuestaJson(ejecucion.status, { error: ejecucion.error });

      const datos = extraerJson(ejecucion.contenido);
      if (!datos) {
        return respuestaJson(502, {
          error: "La IA no devolvió un JSON válido para el resumen de la minuta.",
        });
      }
      return respuestaJson(200, {
        accion: "resumen_l10",
        ...normalizarResumenL10(datos),
        modelo: opciones.cfg.modelo,
        uso: ejecucion.uso,
      });
    }

    if (payload.accion === "causa_raiz") {
      let issue: IssueEosIa | null = payload.issue ?? null;
      if (!issue && payload.issueId) {
        issue = await cargarIssue(supabaseAdmin, payload.issueId);
        if (!issue) {
          return respuestaJson(404, { error: "No se encontró el Issue indicado." });
        }
      }
      if (!issue) {
        return respuestaJson(400, { error: "Envía issueId o un objeto issue." });
      }
      const ejecucion = await ejecutarModelo(opciones, construirMensajesCausaRaiz(issue));
      if (!ejecucion.ok) return respuestaJson(ejecucion.status, { error: ejecucion.error });

      const datos = extraerJson(ejecucion.contenido);
      if (!datos) {
        return respuestaJson(502, {
          error: "La IA no devolvió un JSON válido con las causas raíz.",
        });
      }
      return respuestaJson(200, {
        accion: "causa_raiz",
        ...normalizarCausaRaiz(datos),
        modelo: opciones.cfg.modelo,
        uso: ejecucion.uso,
      });
    }

    const ejecucion = await ejecutarModelo(
      opciones,
      construirMensajesBorradorVto(payload.notas),
    );
    if (!ejecucion.ok) return respuestaJson(ejecucion.status, { error: ejecucion.error });

    const datos = extraerJson(ejecucion.contenido);
    if (!datos) {
      return respuestaJson(502, {
        error: "La IA no devolvió un JSON válido para el borrador del V/TO.",
      });
    }
    return respuestaJson(200, {
      accion: "borrador_vto",
      borrador: normalizarBorradorVto(datos),
      modelo: opciones.cfg.modelo,
      uso: ejecucion.uso,
    });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : String(error);
    console.error("eos-ai: error no controlado:", mensaje);
    return respuestaJson(500, { error: "Error interno al procesar la solicitud de IA." });
  }
}

serve((req) =>
  conTelemetriaEdge(req, { nombre: "eos-ai", umbralMs: 15000 }, () => manejarEosIa(req)),
);

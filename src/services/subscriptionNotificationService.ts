/**
 * Centro de notificaciones: historial de envíos y reintentos manuales.
 * El reintento se ejecuta por la Edge Function (validación de permisos en
 * backend), no actualizando el log directamente desde el cliente.
 */
import { supabase } from "@/integrations/supabase/client";
import { auditLog } from "@/utils/auditHelper";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
import type {
  CanalNotificacion,
  EjecucionCron,
  EstadoNotificacion,
  EventoSubscripcion,
  LogNotificacion,
} from "@/types/subscription";

const MODULO = "servicios";

export interface FiltrosLogs {
  evento?: EventoSubscripcion | "todos";
  canal?: CanalNotificacion | "todos";
  estado?: EstadoNotificacion | "todos";
  subscriptionId?: string;
  desde?: string; // YYYY-MM-DD
  hasta?: string;
}

export const fetchLogs = async (
  filtros: FiltrosLogs = {},
  limite = 200,
): Promise<LogNotificacion[]> => {
  let query = supabase
    .from("subscription_notification_logs")
    .select("*, subscriptions(id, nombre)")
    .order("fecha_generada", { ascending: false })
    .limit(limite);
  if (filtros.evento && filtros.evento !== "todos") query = query.eq("evento", filtros.evento);
  if (filtros.canal && filtros.canal !== "todos") query = query.eq("canal", filtros.canal);
  if (filtros.estado && filtros.estado !== "todos") query = query.eq("estado", filtros.estado);
  if (filtros.subscriptionId) query = query.eq("subscription_id", filtros.subscriptionId);
  if (filtros.desde) query = query.gte("fecha_generada", `${filtros.desde}T00:00:00`);
  if (filtros.hasta) query = query.lte("fecha_generada", `${filtros.hasta}T23:59:59`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as LogNotificacion[];
};

export const fetchLogsPage = async (
  filtros: FiltrosLogs = {},
  pagination: PaginationParams = {},
): Promise<PaginatedResult<LogNotificacion>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("subscription_notification_logs")
    .select("*, subscriptions(id, nombre)", { count: "exact" })
    .order("fecha_generada", { ascending: false })
    .range(from, to);
  if (filtros.evento && filtros.evento !== "todos") query = query.eq("evento", filtros.evento);
  if (filtros.canal && filtros.canal !== "todos") query = query.eq("canal", filtros.canal);
  if (filtros.estado && filtros.estado !== "todos") query = query.eq("estado", filtros.estado);
  if (filtros.subscriptionId) query = query.eq("subscription_id", filtros.subscriptionId);
  if (filtros.desde) query = query.gte("fecha_generada", `${filtros.desde}T00:00:00`);
  if (filtros.hasta) query = query.lte("fecha_generada", `${filtros.hasta}T23:59:59`);

  const { data, error, count } = await query;
  if (error) throw error;
  return buildPaginatedResult((data ?? []) as unknown as LogNotificacion[], count ?? 0, page, pageSize);
};

export interface ResumenEjecuciones {
  id: string;
  fecha_programada: string;
  estado: string;
  procesadas: number;
  alertas_generadas: number;
  emails_enviados: number;
  slack_enviados: number;
  fallos: number;
  inicio: string;
  fin: string | null;
  error: string | null;
}

export const fetchEjecuciones = async (limite = 30): Promise<ResumenEjecuciones[]> => {
  const { data, error } = await supabase
    .from("subscription_cron_runs")
    .select("*")
    .order("fecha_programada", { ascending: false })
    .limit(limite);
  if (error) throw error;
  return (data ?? []) as unknown as ResumenEjecuciones[];
};

/**
 * Reintento manual de una notificación fallida: invoca la Edge Function con el
 * JWT del usuario (la función valida rol admin/owner/tecnico en backend).
 * El dedupe de la tabla evita duplicados.
 */
export const reintentarNotificacion = async (
  logId: string,
): Promise<{ ok: boolean; mensaje?: string }> => {
  const { data, error } = await supabase.functions.invoke("subscription-notifications", {
    body: { trigger: "retry", log_id: logId },
  });
  if (error) {
    console.error("Error al reintentar notificación:", error);
    return { ok: false, mensaje: typeof error === "string" ? error : error.message };
  }
  const resultado = (data ?? {}) as { enviados?: number; fallos?: number; mensaje?: string };
  await auditLog.log({
    action: "ASSIGN",
    module: MODULO,
    entity_type: "notification_log",
    entity_description: "Reintento manual de notificación",
    additional_data: { log_id: logId, ...resultado },
  });
  return { ok: (resultado.enviados ?? 0) > 0, mensaje: resultado.mensaje };
};

/** Disparo manual del ciclo diario (útil para probar tras configurar). */
export const ejecutarCicloManual = async (): Promise<{
  ok: boolean;
  status?: string;
  emails_enviados?: number;
  slack_enviados?: number;
  alertas_generadas?: number;
}> => {
  // Con el JWT del usuario la función valida rol; el trigger "manual" sigue la
  // misma ruta del ciclo diario (idempotente por fecha).
  const { data, error } = await supabase.functions.invoke("subscription-notifications", {
    body: { trigger: "manual" },
  });
  if (error) {
    console.error("Error al ejecutar ciclo manual:", error);
    return { ok: false };
  }
  const resultado = (data ?? {}) as EjecucionCron & {
    status?: string;
    emails_enviados?: number;
    slack_enviados?: number;
    alertas_generadas?: number;
  };
  await auditLog.log({
    action: "CREATE",
    module: MODULO,
    entity_type: "cron_run",
    entity_description: "Ejecución manual del ciclo de notificaciones",
    additional_data: { resultado: resultado.status ?? "" },
  });
  return { ok: true, ...resultado };
};

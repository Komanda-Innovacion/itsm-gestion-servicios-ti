/**
 * Servicio de persistencia y consulta de las peticiones lentas detectadas
 * con OpenTelemetry.
 *
 * La tabla `slow_requests` almacena una fila por petición que superó el
 * umbral de latencia configurado. Las inserciones las hace el navegador
 * (usuario autenticado, RLS `user_id = auth.uid()`) y las consultas están
 * reservadas al rol `owner` (política RLS de la tabla).
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { OrigenPeticionLenta } from "@/integrations/otel/storePeticionesLentas";

export interface FilaPeticionLenta {
  id: string;
  trace_id: string | null;
  span_id: string | null;
  operation: string;
  source: OrigenPeticionLenta;
  http_method: string | null;
  http_url: string | null;
  http_status_code: number | null;
  duration_ms: number;
  threshold_ms: number;
  user_id: string | null;
  route: string | null;
  user_agent: string | null;
  attributes: Record<string, unknown> | null;
  created_at: string;
}

export interface ResumenOperacionLenta {
  operation: string;
  total: number;
  avg_ms: number;
  p50_ms: number;
  max_ms: number;
}

export interface PuntoLatenciaPorHora {
  hora: string;
  total: number;
  avg_ms: number;
  max_ms: number;
}

export interface EstadisticasLatencia {
  total: number;
  avg_ms: number;
  p50_ms: number;
  p95_ms: number;
  max_ms: number;
  errores: number;
  por_operacion: ResumenOperacionLenta[];
  por_hora: PuntoLatenciaPorHora[];
}

export interface FiltrosPeticionesLentas {
  /** Fecha inicial (ISO). */
  desde?: string;
  /** Fecha final (ISO). */
  hasta?: string;
  /** Filtra por origen (frontend o edge_function). */
  origen?: OrigenPeticionLenta | "todos";
  /** Latencia mínima en ms. */
  duracionMinimaMs?: number;
  /** Límite de filas devueltas. */
  limite?: number;
}

export interface NuevoRegistroPeticionLenta {
  traceId?: string;
  spanId?: string;
  operation: string;
  source: OrigenPeticionLenta;
  httpMethod?: string;
  httpUrl?: string;
  httpStatusCode?: number;
  durationMs: number;
  thresholdMs: number;
  userId?: string | null;
  route?: string;
  userAgent?: string;
  attributes?: Record<string, unknown>;
}

type InsercionPeticionLenta = {
  trace_id?: string | null;
  span_id?: string | null;
  operation: string;
  source: OrigenPeticionLenta;
  http_method?: string | null;
  http_url?: string | null;
  http_status_code?: number | null;
  duration_ms: number;
  threshold_ms?: number;
  user_id?: string | null;
  route?: string | null;
  user_agent?: string | null;
  attributes?: Record<string, unknown> | null;
};

/**
 * Esquema local de la tabla `slow_requests`.
 *
 * La tabla se creó con la migración `20261109000000_slow_requests_telemetria.sql`
 * y todavía no está en los tipos generados de Supabase. Se declara aquí para
 * que el servicio quede tipado (mismo patrón que `passwordVaultService`).
 */
interface SlowRequestsSchema {
  public: {
    Tables: {
      slow_requests: {
        Row: FilaPeticionLenta;
        Insert: InsercionPeticionLenta;
        Update: Partial<InsercionPeticionLenta>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      slow_requests_stats: {
        Args: { p_since?: string; p_source?: string | null };
        Returns: EstadisticasLatencia;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}

const db = supabase as unknown as SupabaseClient<SlowRequestsSchema>;

/** Obtiene el usuario de la sesión actual sin disparar peticiones de red. */
async function obtenerUsuarioActual(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Guarda una petición lenta. Es fire-and-forget: un fallo al guardar la
 * telemetría nunca debe afectar la experiencia del usuario.
 */
export async function registrarPeticionLenta(
  registro: NuevoRegistroPeticionLenta,
): Promise<boolean> {
  try {
    const userId = registro.userId ?? (await obtenerUsuarioActual());
    // La política RLS exige que la fila pertenezca al usuario autenticado;
    // sin sesión no hay nada que atribuir y el insert sería rechazado.
    if (!userId) return false;

    const { error } = await db
      .from("slow_requests")
      .insert({
        trace_id: registro.traceId ?? null,
        span_id: registro.spanId ?? null,
        operation: registro.operation,
        source: registro.source,
        http_method: registro.httpMethod ?? null,
        http_url: registro.httpUrl ?? null,
        http_status_code: registro.httpStatusCode ?? null,
        duration_ms: registro.durationMs,
        threshold_ms: registro.thresholdMs,
        user_id: userId,
        route: registro.route ?? null,
        user_agent: registro.userAgent ?? null,
        attributes: registro.attributes ?? null,
      });

    if (error) return false;
    return true;
  } catch {
    return false;
  }
}

/** Lista las peticiones lentas más recientes que fulfill the filtros. */
export async function listarPeticionesLentas(
  filtros: FiltrosPeticionesLentas = {},
): Promise<FilaPeticionLenta[]> {
  let query = db
    .from("slow_requests")
    .select(
      "id, trace_id, span_id, operation, source, http_method, http_url, http_status_code, duration_ms, threshold_ms, user_id, route, user_agent, attributes, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(filtros.limite ?? 100);

  if (filtros.desde) query = query.gte("created_at", filtros.desde);
  if (filtros.hasta) query = query.lte("created_at", filtros.hasta);
  if (filtros.origen && filtros.origen !== "todos") query = query.eq("source", filtros.origen);
  if (filtros.duracionMinimaMs !== undefined) {
    query = query.gte("duration_ms", filtros.duracionMinimaMs);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as FilaPeticionLenta[];
}

/** Percentil con interpolación lineal (equivalente a percentile_cont). */
function percentil(ordenados: number[], proporcion: number): number {
  if (ordenados.length === 0) return 0;
  if (ordenados.length === 1) return ordenados[0];
  const posicion = (ordenados.length - 1) * proporcion;
  const inferior = Math.floor(posicion);
  const superior = Math.ceil(posicion);
  if (inferior === superior) return ordenados[inferior];
  const peso = posicion - inferior;
  return ordenados[inferior] * (1 - peso) + ordenados[superior] * peso;
}

/**
 * Calcula localmente los agregados del dashboard a partir de las filas.
 * Se usa cuando el filtro de telemetría de terceros está activo, ya que la
 * RPC `slow_requests_stats` agrega todas las filas del periodo.
 */
export function calcularEstadisticasLatencias(
  filas: FilaPeticionLenta[],
): EstadisticasLatencia {
  if (filas.length === 0) {
    return {
      total: 0,
      avg_ms: 0,
      p50_ms: 0,
      p95_ms: 0,
      max_ms: 0,
      errores: 0,
      por_operacion: [],
      por_hora: [],
    };
  }

  const duraciones = filas
    .map((fila) => Number(fila.duration_ms))
    .filter((valor) => Number.isFinite(valor))
    .sort((a, b) => a - b);
  const total = filas.length;
  const suma = duraciones.reduce((acumulado, valor) => acumulado + valor, 0);

  const operaciones = new Map<
    string,
    { total: number; suma: number; duraciones: number[]; max: number }
  >();
  const horas = new Map<string, { total: number; suma: number; max: number }>();

  for (const fila of filas) {
    const duracion = Number(fila.duration_ms);
    const operacion = operaciones.get(fila.operation) ?? {
      total: 0,
      suma: 0,
      duraciones: [],
      max: 0,
    };
    operacion.total += 1;
    operacion.suma += duracion;
    operacion.duraciones.push(duracion);
    operacion.max = Math.max(operacion.max, duracion);
    operaciones.set(fila.operation, operacion);

    const fecha = new Date(fila.created_at);
    if (!Number.isNaN(fecha.getTime())) {
      fecha.setMinutes(0, 0, 0);
      const clave = fecha.toISOString();
      const hora = horas.get(clave) ?? { total: 0, suma: 0, max: 0 };
      hora.total += 1;
      hora.suma += duracion;
      hora.max = Math.max(hora.max, duracion);
      horas.set(clave, hora);
    }
  }

  const por_operacion: ResumenOperacionLenta[] = Array.from(operaciones.entries())
    .map(([operation, datos]) => {
      const ordenadas = [...datos.duraciones].sort((a, b) => a - b);
      return {
        operation,
        total: datos.total,
        avg_ms: Math.round(datos.suma / datos.total),
        p50_ms: Math.round(percentil(ordenadas, 0.5)),
        max_ms: Math.round(datos.max),
      };
    })
    .sort((a, b) => b.total - a.total || b.max_ms - a.max_ms)
    .slice(0, 10);

  const por_hora: PuntoLatenciaPorHora[] = Array.from(horas.entries())
    .map(([hora, datos]) => ({
      hora,
      total: datos.total,
      avg_ms: Math.round(datos.suma / datos.total),
      max_ms: Math.round(datos.max),
    }))
    .sort((a, b) => a.hora.localeCompare(b.hora));

  return {
    total,
    avg_ms: Math.round(suma / total),
    p50_ms: Math.round(percentil(duraciones, 0.5)),
    p95_ms: Math.round(percentil(duraciones, 0.95)),
    max_ms: Math.round(duraciones[duraciones.length - 1] ?? 0),
    errores: filas.filter((fila) => (fila.http_status_code ?? 0) >= 400).length,
    por_operacion,
    por_hora,
  };
}

/** Obtiene los agregados de latencia calculados en PostgreSQL. */
export async function obtenerEstadisticasLatencia(
  filtros: FiltrosPeticionesLentas = {},
): Promise<EstadisticasLatencia> {
  const { data, error } = await db.rpc("slow_requests_stats", {
    p_since: filtros.desde ?? new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    p_source: filtros.origen && filtros.origen !== "todos" ? filtros.origen : null,
  });

  if (error) throw error;

  const stats = (data ?? {}) as Partial<EstadisticasLatencia>;
  return {
    total: Number(stats.total ?? 0),
    avg_ms: Number(stats.avg_ms ?? 0),
    p50_ms: Number(stats.p50_ms ?? 0),
    p95_ms: Number(stats.p95_ms ?? 0),
    max_ms: Number(stats.max_ms ?? 0),
    errores: Number(stats.errores ?? 0),
    por_operacion: (stats.por_operacion ?? []) as ResumenOperacionLenta[],
    por_hora: (stats.por_hora ?? []) as PuntoLatenciaPorHora[],
  };
}

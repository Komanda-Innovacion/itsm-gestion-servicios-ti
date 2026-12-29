import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { lunesDeSemana } from "@/lib/eos";
import type { EosMetrica, EosPerfil, EosValorSemana } from "@/types/eos";
import type { MetricaFormValues } from "@/schemas/eosSchema";

const cliente = supabase as unknown as SupabaseClient;

export interface ValorSemanaInput {
  metrica_id: string;
  meta: number | null;
  real: number | null;
  nota?: string | null;
}

async function obtenerUsuarioActual(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Usuario no autenticado");
  return user.id;
}

function normalizarPerfil(valor: unknown): EosPerfil | null {
  if (!valor) return null;
  const item = Array.isArray(valor) ? valor[0] : valor;
  if (!item || typeof item !== "object") return null;
  const obj = item as Record<string, unknown>;
  if (typeof obj.id !== "string") return null;
  return {
    id: obj.id,
    full_name: typeof obj.full_name === "string" ? obj.full_name : null,
    username: typeof obj.username === "string" ? obj.username : "",
    role: typeof obj.role === "string" ? obj.role : undefined,
  };
}

function aNumeroOpcional(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

function normalizarMetrica(row: Record<string, unknown>): EosMetrica {
  return {
    id: String(row.id ?? ""),
    nombre: String(row.nombre ?? ""),
    descripcion: typeof row.descripcion === "string" ? row.descripcion : null,
    unidad: typeof row.unidad === "string" ? row.unidad : null,
    meta: aNumeroOpcional(row.meta),
    direccion: row.direccion === "menor_mejor" ? "menor_mejor" : "mayor_mejor",
    fuente: row.fuente === "auto" ? "auto" : "manual",
    clave_automatica: typeof row.clave_automatica === "string" ? row.clave_automatica : null,
    owner_id: typeof row.owner_id === "string" ? row.owner_id : null,
    orden: Number(row.orden ?? 0),
    activo: row.activo !== false,
    created_by: typeof row.created_by === "string" ? row.created_by : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
    owner: normalizarPerfil(row.owner ?? row.profiles),
  };
}

function normalizarValorSemana(row: Record<string, unknown>): EosValorSemana {
  return {
    id: String(row.id ?? ""),
    metrica_id: String(row.metrica_id ?? ""),
    semana_inicio: String(row.semana_inicio ?? ""),
    meta: aNumeroOpcional(row.meta),
    valor: aNumeroOpcional(row.valor),
    nota: typeof row.nota === "string" ? row.nota : null,
    registrado_por: typeof row.registrado_por === "string" ? row.registrado_por : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

/**
 * Guarda en una sola operación (upsert) la meta y el valor real de la semana
 * para las métricas capturadas. La semana se normaliza siempre al lunes UTC.
 */
export async function upsertValoresSemana(
  semanaInicio: string,
  valores: ValorSemanaInput[],
): Promise<void> {
  if (valores.length === 0) return;

  const semana = lunesDeSemana(semanaInicio);
  const usuarioId = await obtenerUsuarioActual();
  const ahora = nowUTC();

  const filas = valores.map((valor) => ({
    metrica_id: valor.metrica_id,
    semana_inicio: semana,
    meta: valor.meta,
    valor: valor.real,
    nota: valor.nota ?? null,
    registrado_por: usuarioId,
    updated_at: ahora,
  }));

  const { error } = await cliente
    .from("eos_scorecard_semanas")
    .upsert(filas, { onConflict: "metrica_id,semana_inicio" });

  if (error) throw error;
}

export const eosScorecardService = {
  async fetchMetricas(soloActivas = true): Promise<EosMetrica[]> {
    let query = cliente
      .from("eos_scorecard_metricas")
      .select(
        `*,
        owner:profiles!eos_scorecard_metricas_owner_id_fkey(id, full_name, username, role)`,
      )
      .order("orden", { ascending: true })
      .order("nombre", { ascending: true });

    if (soloActivas) query = query.eq("activo", true);

    const { data, error } = await query;
    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(normalizarMetrica);
  },

  async crearMetrica(input: MetricaFormValues): Promise<string> {
    const usuarioId = await obtenerUsuarioActual();
    const { data, error } = await cliente
      .from("eos_scorecard_metricas")
      .insert({
        nombre: input.nombre,
        descripcion: input.descripcion ?? null,
        unidad: input.unidad || null,
        meta: input.meta ?? null,
        direccion: input.direccion,
        owner_id: input.owner_id || null,
        orden: input.orden,
        activo: input.activo,
        created_by: usuarioId,
        updated_at: nowUTC(),
      })
      .select("id")
      .single();

    if (error) throw error;
    return String(data.id);
  },

  async actualizarMetrica(id: string, input: MetricaFormValues): Promise<void> {
    const { error } = await cliente
      .from("eos_scorecard_metricas")
      .update({
        nombre: input.nombre,
        descripcion: input.descripcion ?? null,
        unidad: input.unidad || null,
        meta: input.meta ?? null,
        direccion: input.direccion,
        owner_id: input.owner_id || null,
        orden: input.orden,
        activo: input.activo,
        updated_at: nowUTC(),
      })
      .eq("id", id);

    if (error) throw error;
  },

  async fetchSemanas(semanas: string[]): Promise<EosValorSemana[]> {
    if (semanas.length === 0) return [];
    const semanasNormalizadas = Array.from(new Set(semanas.map((semana) => lunesDeSemana(semana))));
    const { data, error } = await cliente
      .from("eos_scorecard_semanas")
      .select("*")
      .in("semana_inicio", semanasNormalizadas);

    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(normalizarValorSemana);
  },

  async recalcularMetricas(semana?: string): Promise<number> {
    const parametros = semana ? { p_semana: lunesDeSemana(semana) } : {};
    const { data, error } = await cliente.rpc("eos_sync_metricas", parametros);
    if (error) throw error;
    return Number(data ?? 0);
  },

  upsertValoresSemana,
};

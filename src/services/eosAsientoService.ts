import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { asientoGeneraCiclo } from "@/lib/eos";
import type {
  EosAsiento,
  EosCalificacionValor,
  EosPeopleAnalyzerCalificacion,
} from "@/types/eos";
import type { AsientoFormValues, CalificacionPeopleAnalyzerFormValues } from "@/schemas/eosSchema";

const cliente = supabase as unknown as SupabaseClient;

function textoONull(valor: unknown): string | null {
  return typeof valor === "string" && valor.length > 0 ? valor : null;
}

function normalizarAsiento(row: Record<string, unknown>): EosAsiento {
  return {
    id: String(row.id ?? ""),
    nombre_asiento: String(row.nombre_asiento ?? ""),
    persona_id: textoONull(row.persona_id),
    reporta_a: textoONull(row.reporta_a),
    responsabilidad: textoONull(row.responsabilidad),
    orden: Number(row.orden ?? 0),
    activo: row.activo === undefined ? true : Boolean(row.activo),
    created_at: String(row.created_at ?? ""),
  };
}

function normalizarCalificacion(row: Record<string, unknown>): EosPeopleAnalyzerCalificacion {
  return {
    id: String(row.id ?? ""),
    persona_id: String(row.persona_id ?? ""),
    valor_index: Number(row.valor_index ?? 0),
    calificacion: row.calificacion as EosCalificacionValor,
    actualizado_por: textoONull(row.actualizado_por),
    created_at: String(row.created_at ?? ""),
  };
}

async function obtenerUsuarioActual(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Usuario no autenticado");
  return user.id;
}

export const eosAsientoService = {
  async fetchAsientos(): Promise<EosAsiento[]> {
    const { data, error } = await cliente
      .from("eos_asientos")
      .select("*")
      .order("orden", { ascending: true })
      .order("nombre_asiento", { ascending: true });

    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(normalizarAsiento);
  },

  async crearAsiento(valores: AsientoFormValues): Promise<EosAsiento> {
    const { data, error } = await cliente
      .from("eos_asientos")
      .insert({
        nombre_asiento: valores.nombre_asiento.trim(),
        persona_id: valores.persona_id || null,
        reporta_a: valores.reporta_a || null,
        responsabilidad: valores.responsabilidad?.trim() || null,
        orden: valores.orden,
        activo: valores.activo,
      })
      .select("*")
      .single();

    if (error) throw error;
    return normalizarAsiento(data as Record<string, unknown>);
  },

  async actualizarAsiento(id: string, valores: AsientoFormValues): Promise<EosAsiento> {
    const padreId = valores.reporta_a || null;

    if (padreId) {
      const { data, error } = await cliente.from("eos_asientos").select("id, reporta_a");
      if (error) throw error;
      const asientos = (data ?? []) as Pick<EosAsiento, "id" | "reporta_a">[];
      if (asientoGeneraCiclo(asientos, id, padreId)) {
        throw new Error(
          "Un asiento no puede reportar a sí mismo ni a uno de sus subordinados.",
        );
      }
    }

    const { data, error } = await cliente
      .from("eos_asientos")
      .update({
        nombre_asiento: valores.nombre_asiento.trim(),
        persona_id: valores.persona_id || null,
        reporta_a: padreId,
        responsabilidad: valores.responsabilidad?.trim() || null,
        orden: valores.orden,
        activo: valores.activo,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) throw error;
    return normalizarAsiento(data as Record<string, unknown>);
  },

  async eliminarAsiento(id: string): Promise<void> {
    const { error } = await cliente.from("eos_asientos").delete().eq("id", id);
    if (error) throw error;
  },

  async fetchCalificaciones(): Promise<EosPeopleAnalyzerCalificacion[]> {
    const { data, error } = await cliente
      .from("eos_people_analyzer")
      .select("*")
      .order("persona_id", { ascending: true })
      .order("valor_index", { ascending: true });

    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(normalizarCalificacion);
  },

  async guardarCalificacion(
    valores: CalificacionPeopleAnalyzerFormValues,
  ): Promise<EosPeopleAnalyzerCalificacion> {
    const usuarioId = await obtenerUsuarioActual();
    const { data, error } = await cliente
      .from("eos_people_analyzer")
      .upsert(
        {
          persona_id: valores.persona_id,
          valor_index: valores.valor_index,
          calificacion: valores.calificacion,
          actualizado_por: usuarioId,
          created_at: nowUTC(),
        },
        { onConflict: "persona_id,valor_index" },
      )
      .select("*")
      .single();

    if (error) throw error;
    return normalizarCalificacion(data as Record<string, unknown>);
  },
};

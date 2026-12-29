import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { acuerdoService } from "@/services/acuerdoService";
import { eosAlertsService } from "@/services/eosAlertsService";
import type { EosAcuerdoResumen, EosPerfil, EosRock } from "@/types/eos";
import type { RockFormValues } from "@/schemas/eosSchema";

const cliente = supabase as unknown as SupabaseClient;

export interface CrearRockInput extends RockFormValues {
  trimestre: string;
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

function normalizarAcuerdo(valor: unknown): EosAcuerdoResumen | null {
  if (!valor) return null;
  const item = Array.isArray(valor) ? valor[0] : valor;
  if (!item || typeof item !== "object") return null;
  const obj = item as Record<string, unknown>;
  if (typeof obj.id !== "string") return null;
  const avance = obj.porcentaje_avance;
  return {
    id: obj.id,
    folio: typeof obj.folio === "string" ? obj.folio : "",
    titulo: typeof obj.titulo === "string" ? obj.titulo : "",
    porcentaje_avance:
      typeof avance === "number"
        ? avance
        : typeof avance === "string" && avance !== ""
          ? Number(avance)
          : null,
    estado: typeof obj.estado === "string" ? obj.estado : "",
  };
}

function normalizarRock(row: Record<string, unknown>): EosRock {
  const ownerRaw = row.owner ?? row.profiles;
  const acuerdoRaw = row.acuerdo ?? row.acuerdos;
  return {
    id: String(row.id ?? ""),
    titulo: String(row.titulo ?? ""),
    descripcion: typeof row.descripcion === "string" ? row.descripcion : null,
    trimestre: String(row.trimestre ?? ""),
    owner_id: typeof row.owner_id === "string" ? row.owner_id : null,
    fecha_limite: typeof row.fecha_limite === "string" ? row.fecha_limite : null,
    estado: (row.estado as EosRock["estado"]) ?? "no_iniciado",
    porcentaje_avance: Number(row.porcentaje_avance ?? 0),
    acuerdo_id: typeof row.acuerdo_id === "string" ? row.acuerdo_id : null,
    motivo_incumplimiento:
      typeof row.motivo_incumplimiento === "string" ? row.motivo_incumplimiento : null,
    motivo_cancelacion:
      typeof row.motivo_cancelacion === "string" ? row.motivo_cancelacion : null,
    fecha_completado: typeof row.fecha_completado === "string" ? row.fecha_completado : null,
    created_by: typeof row.created_by === "string" ? row.created_by : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
    owner: normalizarPerfil(ownerRaw),
    acuerdo: normalizarAcuerdo(acuerdoRaw),
  };
}

async function crearAcuerdoDesdeRock(input: {
  titulo: string;
  descripcion?: string | null;
  owner_id?: string | null;
  fecha_limite?: string | null;
}): Promise<string> {
  return acuerdoService.create({
    titulo: input.titulo,
    descripcion: input.descripcion ?? null,
    responsable_principal: input.owner_id ?? null,
    prioridad: "media",
    origen: "otro",
    fecha_compromiso: input.fecha_limite
      ? `${input.fecha_limite.slice(0, 10)}T12:00:00.000Z`
      : null,
  });
}

export const eosRockService = {
  async fetchRocks(trimestre: string): Promise<EosRock[]> {
    const { data, error } = await cliente
      .from("eos_rocks")
      .select(
        `*,
        owner:profiles!eos_rocks_owner_id_fkey(id, full_name, username, role),
        acuerdo:acuerdos!eos_rocks_acuerdo_id_fkey(id, folio, titulo, porcentaje_avance, estado)`,
      )
      .eq("trimestre", trimestre)
      .order("fecha_limite", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });

    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(normalizarRock);
  },

  async crearRock(input: CrearRockInput, crearAcuerdo = false): Promise<EosRock> {
    const usuarioId = await obtenerUsuarioActual();
    const ahora = nowUTC();
    let acuerdoId: string | null = null;

    if (crearAcuerdo) {
      acuerdoId = await crearAcuerdoDesdeRock({
        titulo: input.titulo,
        descripcion: input.descripcion,
        owner_id: input.owner_id,
        fecha_limite: input.fecha_limite,
      });
    }

    try {
      const { data, error } = await cliente
        .from("eos_rocks")
        .insert({
          titulo: input.titulo,
          descripcion: input.descripcion ?? null,
          trimestre: input.trimestre,
          owner_id: input.owner_id,
          fecha_limite: input.fecha_limite || null,
          estado: input.estado,
          porcentaje_avance: input.porcentaje_avance,
          acuerdo_id: acuerdoId,
          created_by: usuarioId,
          updated_at: ahora,
        })
        .select("*")
        .single();

      if (error) throw error;
      if (input.estado === "en_riesgo") {
        await eosAlertsService.enviarPendientes().catch(() => undefined);
      }
      return normalizarRock(data as Record<string, unknown>);
    } catch (error) {
      if (acuerdoId) {
        await acuerdoService.delete(acuerdoId).catch(() => undefined);
      }
      throw error;
    }
  },

  async actualizarRock(id: string, input: RockFormValues): Promise<void> {
    const { error } = await cliente
      .from("eos_rocks")
      .update({
        titulo: input.titulo,
        descripcion: input.descripcion ?? null,
        owner_id: input.owner_id,
        fecha_limite: input.fecha_limite || null,
        estado: input.estado,
        porcentaje_avance: input.porcentaje_avance,
        updated_at: nowUTC(),
      })
      .eq("id", id);

    if (error) throw error;
    if (input.estado === "en_riesgo") {
      await eosAlertsService.enviarPendientes().catch(() => undefined);
    }
  },

  async marcarHecho(id: string, motivoIncumplimiento?: string | null): Promise<void> {
    const { error } = await cliente
      .from("eos_rocks")
      .update({
        estado: "completado",
        porcentaje_avance: 100,
        fecha_completado: nowUTC(),
        motivo_incumplimiento: motivoIncumplimiento?.trim() || null,
        updated_at: nowUTC(),
      })
      .eq("id", id);

    if (error) throw error;
  },

  async cancelarRock(id: string, motivoCancelacion?: string | null): Promise<void> {
    const { error } = await cliente
      .from("eos_rocks")
      .update({
        estado: "cancelado",
        motivo_cancelacion: motivoCancelacion?.trim() || null,
        updated_at: nowUTC(),
      })
      .eq("id", id);

    if (error) throw error;
  },

  async crearAcuerdoParaRock(rock: Pick<EosRock, "id" | "titulo" | "descripcion" | "owner_id" | "fecha_limite">): Promise<string> {
    const acuerdoId = await crearAcuerdoDesdeRock({
      titulo: rock.titulo,
      descripcion: rock.descripcion,
      owner_id: rock.owner_id,
      fecha_limite: rock.fecha_limite,
    });

    const { error } = await cliente
      .from("eos_rocks")
      .update({ acuerdo_id: acuerdoId, updated_at: nowUTC() })
      .eq("id", rock.id);

    if (error) throw error;
    return acuerdoId;
  },
};

import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import type { EosVto, EstrategiaMercado } from "@/types/eos";
import type { VtoFormValues } from "@/schemas/eosSchema";
import { VTO_VALORES_INICIALES } from "@/schemas/eosSchema";

const cliente = supabase as unknown as SupabaseClient;

const ESTRATEGIA_VACIA: EstrategiaMercado = {
  mercado_objetivo: "",
  diferenciadores: ["", "", ""],
  proceso_probado: "",
  garantia: "",
};

type RegistroVto = Record<string, unknown>;

function normalizarEstrategia(valor: unknown): EstrategiaMercado {
  if (!valor || typeof valor !== "object") return { ...ESTRATEGIA_VACIA, diferenciadores: ["", "", ""] };
  const obj = valor as Record<string, unknown>;
  const diferenciadoresRaw = Array.isArray(obj.diferenciadores) ? obj.diferenciadores : [];
  const diferenciadores = [0, 1, 2].map((i) => {
    const item = diferenciadoresRaw[i];
    return typeof item === "string" ? item : "";
  });
  return {
    mercado_objetivo: typeof obj.mercado_objetivo === "string" ? obj.mercado_objetivo : "",
    diferenciadores,
    proceso_probado: typeof obj.proceso_probado === "string" ? obj.proceso_probado : "",
    garantia: typeof obj.garantia === "string" ? obj.garantia : "",
  };
}

function normalizarVto(row: RegistroVto): EosVto {
  const texto = (campo: unknown) => (typeof campo === "string" ? campo : "");
  return {
    id: String(row.id ?? ""),
    version: Number(row.version ?? 1),
    vigente: Boolean(row.vigente),
    valores_centrales: texto(row.valores_centrales),
    enfoque_central: texto(row.enfoque_central),
    meta_10_anios: texto(row.meta_10_anios),
    estrategia_mercado: normalizarEstrategia(row.estrategia_mercado),
    imagen_3_anios: texto(row.imagen_3_anios),
    plan_1_anio: texto(row.plan_1_anio),
    rocks_trimestre: texto(row.rocks_trimestre),
    issues_lista: texto(row.issues_lista),
    aprobado_por: typeof row.aprobado_por === "string" ? row.aprobado_por : null,
    aprobado_en: typeof row.aprobado_en === "string" ? row.aprobado_en : null,
    created_by: typeof row.created_by === "string" ? row.created_by : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

function payloadDesdeFormulario(datos: VtoFormValues) {
  return {
    valores_centrales: datos.valores_centrales ?? "",
    enfoque_central: datos.enfoque_central ?? "",
    meta_10_anios: datos.meta_10_anios ?? "",
    estrategia_mercado: datos.estrategia_mercado,
    imagen_3_anios: datos.imagen_3_anios ?? "",
    plan_1_anio: datos.plan_1_anio ?? "",
    rocks_trimestre: datos.rocks_trimestre ?? "",
    issues_lista: datos.issues_lista ?? "",
  };
}

async function obtenerUsuarioActual(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Usuario no autenticado");
  return user.id;
}

async function obtenerSiguienteVersion(): Promise<number> {
  const { data, error } = await cliente
    .from("eos_vto")
    .select("version")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  const maxVersion = data && typeof data.version === "number" ? data.version : 0;
  return maxVersion + 1;
}

export const eosVtoService = {
  async fetchVigente(): Promise<EosVto | null> {
    const { data, error } = await cliente
      .from("eos_vto")
      .select("*")
      .eq("vigente", true)
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data ? normalizarVto(data as RegistroVto) : null;
  },

  async fetchVersiones(): Promise<EosVto[]> {
    const { data, error } = await cliente
      .from("eos_vto")
      .select("*")
      .order("version", { ascending: false });

    if (error) throw error;
    return ((data ?? []) as RegistroVto[]).map(normalizarVto);
  },

  async guardarVigente(datos: VtoFormValues): Promise<EosVto> {
    const usuarioId = await obtenerUsuarioActual();
    const ahora = nowUTC();
    const payload = payloadDesdeFormulario(datos);

    const vigente = await eosVtoService.fetchVigente();
    if (vigente) {
      const { data, error } = await cliente
        .from("eos_vto")
        .update({ ...payload, updated_at: ahora })
        .eq("id", vigente.id)
        .select("*")
        .single();

      if (error) throw error;
      return normalizarVto(data as RegistroVto);
    }

    const version = await obtenerSiguienteVersion();
    const { data, error } = await cliente
      .from("eos_vto")
      .insert({
        ...payload,
        version,
        vigente: true,
        created_by: usuarioId,
        updated_at: ahora,
      })
      .select("*")
      .single();

    if (error) throw error;
    return normalizarVto(data as RegistroVto);
  },

  async aprobarVto(datos: VtoFormValues): Promise<EosVto> {
    const usuarioId = await obtenerUsuarioActual();
    const ahora = nowUTC();
    const version = await obtenerSiguienteVersion();

    const { error: errorAnterior } = await cliente
      .from("eos_vto")
      .update({ vigente: false, updated_at: ahora })
      .eq("vigente", true);
    if (errorAnterior) throw errorAnterior;

    const { data, error } = await cliente
      .from("eos_vto")
      .insert({
        ...payloadDesdeFormulario(datos),
        version,
        vigente: true,
        aprobado_por: usuarioId,
        aprobado_en: ahora,
        created_by: usuarioId,
        updated_at: ahora,
      })
      .select("*")
      .single();

    if (error) throw error;
    return normalizarVto(data as RegistroVto);
  },
};

export function valoresInicialesDesdeVto(vto: EosVto | null | undefined): VtoFormValues {
  if (!vto) {
    return {
      ...VTO_VALORES_INICIALES,
      estrategia_mercado: {
        ...VTO_VALORES_INICIALES.estrategia_mercado,
        diferenciadores: [...VTO_VALORES_INICIALES.estrategia_mercado.diferenciadores],
      },
    };
  }
  return {
    valores_centrales: vto.valores_centrales,
    enfoque_central: vto.enfoque_central,
    meta_10_anios: vto.meta_10_anios,
    estrategia_mercado: {
      mercado_objetivo: vto.estrategia_mercado?.mercado_objetivo ?? "",
      diferenciadores: [0, 1, 2].map(
        (i) => vto.estrategia_mercado?.diferenciadores?.[i] ?? "",
      ),
      proceso_probado: vto.estrategia_mercado?.proceso_probado ?? "",
      garantia: vto.estrategia_mercado?.garantia ?? "",
    },
    imagen_3_anios: vto.imagen_3_anios,
    plan_1_anio: vto.plan_1_anio,
    rocks_trimestre: vto.rocks_trimestre,
    issues_lista: vto.issues_lista,
  };
}

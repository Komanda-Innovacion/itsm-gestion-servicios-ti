import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const cliente = supabase as unknown as SupabaseClient;

export type EosAlertaTipo = "metrica_en_rojo" | "rock_en_riesgo";

export interface EosAlerta {
  id: string;
  tipo: EosAlertaTipo;
  titulo: string;
  mensaje: string;
  owner_id: string | null;
  metrica_id: string | null;
  rock_id: string | null;
  semana_inicio: string | null;
  enviada_en: string | null;
  error_envio: string | null;
  created_at: string;
}

export interface ResultadoEnvioAlertas {
  success: boolean;
  sent: number;
  failed: number;
  skipped: number;
  total: number;
}

function normalizarAlerta(row: Record<string, unknown>): EosAlerta {
  return {
    id: String(row.id ?? ""),
    tipo: row.tipo === "rock_en_riesgo" ? "rock_en_riesgo" : "metrica_en_rojo",
    titulo: String(row.titulo ?? ""),
    mensaje: String(row.mensaje ?? ""),
    owner_id: typeof row.owner_id === "string" ? row.owner_id : null,
    metrica_id: typeof row.metrica_id === "string" ? row.metrica_id : null,
    rock_id: typeof row.rock_id === "string" ? row.rock_id : null,
    semana_inicio: typeof row.semana_inicio === "string" ? row.semana_inicio : null,
    enviada_en: typeof row.enviada_en === "string" ? row.enviada_en : null,
    error_envio: typeof row.error_envio === "string" ? row.error_envio : null,
    created_at: String(row.created_at ?? ""),
  };
}

async function invocarEnvioAlertas(): Promise<ResultadoEnvioAlertas> {
  const { data, error } = await cliente.functions.invoke("send-eos-alerts", {
    body: { trigger: "manual" },
  });
  if (error) throw error;
  const resultado = (data ?? {}) as Partial<ResultadoEnvioAlertas>;
  return {
    success: resultado.success !== false,
    sent: Number(resultado.sent ?? 0),
    failed: Number(resultado.failed ?? 0),
    skipped: Number(resultado.skipped ?? 0),
    total: Number(resultado.total ?? 0),
  };
}

export const eosAlertsService = {
  async fetchRecientes(limite = 20): Promise<EosAlerta[]> {
    const { data, error } = await cliente
      .from("eos_alertas")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limite);

    if (error) throw error;
    return ((data ?? []) as Record<string, unknown>[]).map(normalizarAlerta);
  },

  /**
   * Envía por push las alertas pendientes de `eos_alertas` usando la Edge
   * Function `send-eos-alerts`, que a su vez reutiliza `send-push-notification`.
   */
  enviarPendientes: invocarEnvioAlertas,
};

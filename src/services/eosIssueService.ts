import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import type { EosIssue } from "@/types/eos";
import type { IssueFormValues } from "@/schemas/eosSchema";

const cliente = supabase as unknown as SupabaseClient;

async function obtenerUsuarioActual(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Usuario no autenticado");
  return user.id;
}

export const eosIssueService = {
  async crearIssue(input: IssueFormValues): Promise<string> {
    const usuarioId = await obtenerUsuarioActual();
    const { data, error } = await cliente
      .from("eos_issues")
      .insert({
        titulo: input.titulo,
        descripcion: input.descripcion ?? null,
        prioridad: input.prioridad,
        estado: input.estado,
        owner_id: input.owner_id || null,
        metrica_id: input.metrica_id || null,
        fecha_identificacion: input.fecha_identificacion || null,
        created_by: usuarioId,
        updated_at: nowUTC(),
      })
      .select("id")
      .single();

    if (error) throw error;
    return String(data.id);
  },

  async fetchIssues(): Promise<EosIssue[]> {
    const { data, error } = await cliente
      .from("eos_issues")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data ?? []) as EosIssue[];
  },
};

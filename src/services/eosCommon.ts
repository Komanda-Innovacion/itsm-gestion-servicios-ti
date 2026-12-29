import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { EosPerfil } from "@/types/eos";

const cliente = supabase as unknown as SupabaseClient;

export async function listarPerfilesEos(): Promise<EosPerfil[]> {
  const { data, error } = await cliente
    .from("profiles")
    .select("id, full_name, username, role")
    .order("full_name", { ascending: true });

  if (error) throw error;
  return (data ?? []) as EosPerfil[];
}

import { supabase } from "@/integrations/supabase/client";
import { HelpdeskClient } from "@/types/helpdesk";

export class HelpdeskClientRepository {
  async fetchAllWithRelations() {
    const { data, error } = await supabase
      .from("helpdesk_clients")
      .select("*, business_units(name)")
      .order("full_name");

    if (error) throw error;
    return data as HelpdeskClient[];
  }

  async fetchByIdWithRelations(clientId: string) {
    const { data, error } = await supabase
      .from("helpdesk_clients")
      .select("*, business_units(name)")
      .eq("id", clientId)
      .single();

    if (error) throw error;
    return data as HelpdeskClient;
  }

  async create(clientData: Partial<HelpdeskClient>) {
    const { data, error } = await supabase
      .from("helpdesk_clients")
      .insert(clientData as any)
      .select()
      .single();

    if (error) throw error;
    return data as HelpdeskClient;
  }

  async update(clientId: string, updates: Partial<HelpdeskClient>) {
    const { data, error } = await supabase
      .from("helpdesk_clients")
      .update(updates as any)
      .eq("id", clientId)
      .select()
      .single();

    if (error) throw error;
    return data as HelpdeskClient;
  }

  async delete(clientId: string) {
    const { error } = await supabase.from("helpdesk_clients").delete().eq("id", clientId);

    if (error) throw error;
  }

  async search(query: string) {
    const { data, error } = await supabase
      .from("helpdesk_clients")
      .select("*, business_units(name)")
      .or(`full_name.ilike.%${query}%,email.ilike.%${query}%`)
      .order("full_name");

    if (error) throw error;
    return data as HelpdeskClient[];
  }
}

export const helpdeskClientRepository = new HelpdeskClientRepository();
export type { HelpdeskClient };

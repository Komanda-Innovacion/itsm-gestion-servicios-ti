import { supabase } from "@/integrations/supabase/client";
import { Branch, ServicePolicy } from "@/types/helpdesk";

export const branchService = {
  async fetchAll(): Promise<Branch[]> {
    const { data, error } = await supabase
      .from("branches")
      .select(`
        *,
        accounts!inner(commercial_name)
      `)
      .order("name");

    if (error) throw error;
    return data as any as Branch[];
  },

  async fetchByAccount(accountId: string): Promise<Branch[]> {
    const { data, error } = await supabase
      .from("branches")
      .select(`
        *,
        accounts!inner(commercial_name)
      `)
      .eq("account_id", accountId)
      .order("name");

    if (error) throw error;
    return data as any as Branch[];
  },

  async fetchById(id: string): Promise<Branch | null> {
    const { data, error } = await supabase
      .from("branches")
      .select(`
        *,
        accounts!inner(commercial_name)
      `)
      .eq("id", id)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as any as Branch;
  },

  async fetchWithActivePolicy(branchId: string): Promise<(Branch & { service_policies: ServicePolicy[] }) | null> {
    const { data, error } = await supabase
      .from("branches")
      .select(`
        *,
        accounts!inner(commercial_name),
        service_policies!inner(
          *,
          policy_plans!inner(*)
        )
      `)
      .eq("id", branchId)
      .eq("service_policies.status", "active")
      .eq("policy_plans.is_active", true)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as any;
  },

  async create(branch: Partial<Branch>): Promise<Branch> {
    const { data, error } = await supabase
      .from("branches")
      .insert(branch as any)
      .select()
      .single();

    if (error) throw error;
    return data as Branch;
  },

  async update(id: string, updates: Partial<Branch>): Promise<Branch> {
    const { data, error } = await supabase
      .from("branches")
      .update(updates as any)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data as Branch;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from("branches").delete().eq("id", id);
    if (error) throw error;
  },
};
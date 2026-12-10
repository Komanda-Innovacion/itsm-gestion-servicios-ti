import { supabase } from "@/integrations/supabase/client";
import { PolicyPlan } from "@/types/helpdesk";

export const policyPlanService = {
  async fetchAll(onlyActive = true): Promise<PolicyPlan[]> {
    let query = supabase.from("policy_plans").select("*").order("sort_order");
    if (onlyActive) query = query.eq("is_active", true);
    const { data, error } = await query;
    if (error) throw error;
    return data as PolicyPlan[];
  },

  async fetchById(id: string): Promise<PolicyPlan | null> {
    const { data, error } = await supabase
      .from("policy_plans")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as PolicyPlan;
  },

  async fetchByCode(code: string): Promise<PolicyPlan | null> {
    const { data, error } = await supabase
      .from("policy_plans")
      .select("*")
      .eq("code", code)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as PolicyPlan;
  },

  async create(plan: Partial<PolicyPlan>): Promise<PolicyPlan> {
    const { data, error } = await supabase
      .from("policy_plans")
      .insert(plan as any)
      .select()
      .single();

    if (error) throw error;
    return data as PolicyPlan;
  },

  async update(id: string, updates: Partial<PolicyPlan>): Promise<PolicyPlan> {
    const { data, error } = await supabase
      .from("policy_plans")
      .update(updates as any)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data as PolicyPlan;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from("policy_plans").delete().eq("id", id);
    if (error) throw error;
  },

  /** Obtener plan por defecto 'standard' */
  async getDefaultPlan(): Promise<PolicyPlan | null> {
    return this.fetchByCode("standard");
  },

  /** Obtener plan 'none' para casos sin cobertura */
  async getNonePlan(): Promise<PolicyPlan | null> {
    return this.fetchByCode("none");
  },
};
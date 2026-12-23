import { supabase } from "@/integrations/supabase/client";
import { ServicePolicy } from "@/types/helpdesk";

export const servicePolicyService = {
  /**
   * Pólizas de una sucursal (todas, sin filtrar por estado).
   *
   * El join con `policy_plans` es LEFT (no `!inner`): con `!inner`, PostgREST
   * descarta silenciosamente cualquier póliza cuyo plan esté inactivo
   * (`policy_plans.is_active = false` o invisible por RLS), y la fila
   * desaparecería de la tabla al recargar aunque exista en la BD.
   */
  async fetchByBranch(branchId: string): Promise<ServicePolicy[]> {
    const { data, error } = await supabase
      .from("service_policies")
      .select(`
        *,
        policy_plans(*)
      `)
      .eq("branch_id", branchId)
      .order("start_date", { ascending: false });

    if (error) throw error;
    return data as any as ServicePolicy[];
  },

  /**
   * Todas las pólizas de todas las sucursales en una sola consulta.
   *
   * Antes se iteraba sucursal por sucursal (N queries secuenciales) y, si
   * `branches` no había cargado, la lista quedaba vacía sin explicación.
   */
  async fetchAll(): Promise<ServicePolicy[]> {
    const { data, error } = await supabase
      .from("service_policies")
      .select(`
        *,
        policy_plans(*)
      `)
      .order("start_date", { ascending: false });

    if (error) throw error;
    return data as any as ServicePolicy[];
  },

  async fetchActiveByBranch(branchId: string): Promise<ServicePolicy | null> {
    const { data, error } = await supabase
      .from("service_policies")
      .select(`
        *,
        policy_plans!inner(*)
      `)
      .eq("branch_id", branchId)
      .eq("status", "active")
      .eq("policy_plans.is_active", true)
      .order("start_date", { ascending: false })
      .limit(1)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as any as ServicePolicy;
  },

  async fetchActiveWithDetails(branchId: string) {
    const { data, error } = await supabase
      .from("v_active_branch_policy")
      .select("*")
      .eq("branch_id", branchId)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data;
  },

  async create(policy: Partial<ServicePolicy>): Promise<ServicePolicy> {
    // Join LEFT: si el plan viene inactivo, la fila debe crearse igual y
    // devolverse; con `!inner` el INSERT devolvería PGRST116 y se reportaría
    // un falso error aunque la póliza quedara guardada.
    const { data, error } = await supabase
      .from("service_policies")
      .insert(policy as any)
      .select(`
        *,
        policy_plans(*)
      `)
      .single();

    if (error) throw error;
    return data as any as ServicePolicy;
  },

  async update(id: string, updates: Partial<ServicePolicy>): Promise<ServicePolicy> {
    const { data, error } = await supabase
      .from("service_policies")
      .update(updates as any)
      .eq("id", id)
      .select(`
        *,
        policy_plans(*)
      `)
      .single();

    if (error) throw error;
    return data as any as ServicePolicy;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from("service_policies").delete().eq("id", id);
    if (error) throw error;
  },

  /** Expirar pólizas vencidas (para job programado) */
  async expireOverdue(): Promise<number> {
    const { data, error } = await supabase.rpc("expire_overdue_policies");
    if (error) throw error;
    return data as number;
  },
};
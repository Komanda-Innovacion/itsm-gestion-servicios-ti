import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import type { Endpoint, EndpointRule, EndpointsKpis } from "@/types/endpoints";

export interface EndpointFilters {
  search?: string;
  businessUnitId?: string;
  os?: string;
  deviceType?: string;
  commStatus?: string;
  page?: number;
  pageSize?: number;
}

const SELECT = `id, agent_id, hostname, serial_number, manufacturer, model, os_name, os_edition,
  os_version, os_build, os_arch, device_type, cpu_model, cpu_cores, cpu_threads,
  ram_total_mb, ram_free_mb, business_unit_id, asset_id, assigned_to, agent_version,
  agent_status, comm_status, last_seen_at, last_boot_at, last_collection_at,
  pending_updates_count, critical_updates_count, failed_updates_count,
  reboot_pending, min_free_pct, needs_review, review_reason, business_units(name)`;

export const endpointService = {
  async fetchEndpoints(filters: EndpointFilters = {}) {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 20;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase.from("endpoints").select(SELECT, { count: "exact" });
    if (filters.search) {
      const s = `%${filters.search}%`;
      query = query.or(`hostname.ilike.${s},serial_number.ilike.${s},model.ilike.${s}`);
    }
    if (filters.businessUnitId) query = query.eq("business_unit_id", filters.businessUnitId);
    if (filters.os) query = query.ilike("os_name", `%${filters.os}%`);
    if (filters.deviceType) query = query.eq("device_type", filters.deviceType);
    if (filters.commStatus) query = query.eq("comm_status", filters.commStatus);
    const { data, error, count } = await query
      .order("last_seen_at", { ascending: false, nullsFirst: false })
      .range(from, to);
    if (error) throw error;
    const items = (data ?? []) as unknown as Endpoint[];
    return {
      data: items,
      totalCount: count ?? 0,
      currentPage: page,
      pageSize,
      totalPages: Math.ceil((count ?? 0) / pageSize),
    };
  },

  async fetchById(id: string) {
    const { data, error } = await supabase.from("endpoints").select(SELECT).eq("id", id).single();
    if (error) throw error;
    return data as unknown as Endpoint;
  },

  async fetchDrives(endpointId: string) {
    const { data, error } = await supabase
      .from("endpoint_drives")
      .select("*")
      .eq("endpoint_id", endpointId);
    if (error) throw error;
    return data ?? [];
  },

  async fetchUpdates(endpointId: string, state?: string) {
    let q = supabase
      .from("endpoint_updates")
      .select("*")
      .eq("endpoint_id", endpointId)
      .order("detected_at", { ascending: false })
      .limit(200);
    if (state) q = q.eq("install_state", state);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  },

  async fetchAllPendingUpdates(filters: { businessUnitId?: string; severity?: string } = {}) {
    let q = supabase
      .from("endpoint_updates")
      .select(
        "*, endpoints!inner(id,hostname,serial_number,os_name,business_unit_id,business_units(name))",
      )
      .eq("install_state", "pending")
      .order("detected_at", { ascending: false })
      .limit(300);
    if (filters.severity) q = q.eq("severity", filters.severity);
    const { data, error } = await q;
    if (error) throw error;
    let rows = data ?? [];
    if (filters.businessUnitId)
      rows = rows.filter((r: any) => r.endpoints?.business_unit_id === filters.businessUnitId);
    return rows;
  },

  async fetchAlerts(endpointId: string) {
    const { data, error } = await supabase
      .from("endpoint_alerts")
      .select("*")
      .eq("endpoint_id", endpointId)
      .order("last_seen_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },

  async fetchMeasurements(endpointId: string, kind?: string) {
    let q = supabase
      .from("endpoint_measurements")
      .select("*")
      .eq("endpoint_id", endpointId)
      .order("measured_at", { ascending: false })
      .limit(180);
    if (kind) q = q.eq("kind", kind);
    const { data, error } = await q;
    if (error) throw error;
    return data ?? [];
  },

  async fetchTickets(endpointId: string) {
    const { data, error } = await supabase
      .from("tickets")
      .select("id,ticket_number,title,status,priority,created_at")
      .ilike("description", `%[endpoint:${endpointId}]%`)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return data ?? [];
  },

  async fetchKpis(businessUnitId?: string): Promise<EndpointsKpis> {
    let base = supabase
      .from("endpoints")
      .select(
        "id,comm_status,pending_updates_count,critical_updates_count,failed_updates_count,reboot_pending,min_free_pct,last_seen_at",
      );
    if (businessUnitId) base = base.eq("business_unit_id", businessUnitId);
    const { data, error } = await base.limit(2000);
    if (error) throw error;
    const rows = data ?? [];
    const staleCut = Date.now() - 24 * 3600 * 1000;
    const total = rows.length;
    const ok = rows.filter((r: any) => r.comm_status === "ok").length;
    const offline = rows.filter(
      (r: any) =>
        r.comm_status === "offline" ||
        (r.last_seen_at && new Date(r.last_seen_at).getTime() < staleCut - 24 * 3600 * 1000),
    ).length;
    const withPending = rows.filter((r: any) => (r.pending_updates_count ?? 0) > 0).length;
    const compliant = total
      ? rows.filter((r: any) => (r.pending_updates_count ?? 0) === 0 && r.comm_status === "ok")
          .length
      : 0;
    return {
      total,
      ok,
      stale: rows.filter((r: any) => r.comm_status === "stale").length,
      offline,
      pendingUpdates: rows.filter((r: any) => (r.pending_updates_count ?? 0) > 0).length,
      criticalUpdates: rows.filter((r: any) => (r.critical_updates_count ?? 0) > 0).length,
      lowDisk: rows.filter((r: any) => (r.min_free_pct ?? 100) < 10).length,
      perfAlerts: 0,
      installErrors: rows.filter((r: any) => (r.failed_updates_count ?? 0) > 0).length,
      rebootPending: rows.filter((r: any) => r.reboot_pending).length,
      compliancePct: total ? Math.round((compliant / total) * 100) : null,
    };
  },

  async fetchRules() {
    const { data, error } = await supabase.from("endpoint_rules").select("*").order("rule_code");
    if (error) throw error;
    return (data ?? []) as unknown as EndpointRule[];
  },

  async updateRule(id: string, patch: Partial<EndpointRule>) {
    const { error } = await supabase
      .from("endpoint_rules")
      .update({ ...patch, updated_at: nowUTC() } as never)
      .eq("id", id);
    if (error) throw error;
  },

  async fetchTicketCategories() {
    const { data, error } = await supabase
      .from("ticket_categories")
      .select("id, name")
      .order("name");
    if (error) throw error;
    return data ?? [];
  },

  async fetchExecutions(limit = 100) {
    const { data, error } = await supabase
      .from("endpoint_rule_executions")
      .select("*, endpoints(id,hostname)")
      .order("executed_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data ?? [];
  },

  async acknowledgeAlert(id: string) {
    const { error } = await supabase
      .from("endpoint_alerts")
      .update({ status: "acknowledged" })
      .eq("id", id);
    if (error) throw error;
  },

  async createEnrollToken(businessUnitId?: string) {
    const raw = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, "");
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
    const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
    const { error } = await supabase
      .from("endpoint_enroll_tokens")
      .insert({ token_hash: hash, business_unit_id: businessUnitId ?? null });
    if (error) throw error;
    return raw;
  },
};

import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_SETTINGS,
  type AnalyticsSettings,
  type RiskWeight,
  computeExtendedKpis,
  toCsv,
} from "./endpointAnalytics";
import type { Endpoint } from "@/types/endpoints";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
export {
  DEFAULT_SETTINGS,
  classifyOs,
  diskState,
  commBucket,
  ageBucket,
  osSupport,
  scoreRisk,
  computeExtendedKpis,
  toCsv,
} from "./endpointAnalytics";
export type {
  AnalyticsSettings,
  RiskWeight,
  RiskScore,
  DataFreshness,
  ExtendedKpis,
  RiskInput,
} from "./endpointAnalytics";

/* ------------------------------------------------------------------ */
/* Acceso a datos (agregado en servidor, límites acotados)             */
/* ------------------------------------------------------------------ */

export async function fetchSettings(): Promise<AnalyticsSettings> {
  const { data, error } = await supabase.from("endpoint_analytics_settings").select("key,value");
  if (error) throw error;
  const s = { ...DEFAULT_SETTINGS };
  for (const r of (data ?? []) as { key: string; value: Record<string, number | number[]> }[]) {
    const v = r.value ?? {};
    if (r.key === "disk_warn_pct" && typeof v.pct === "number") s.diskWarnPct = v.pct;
    if (r.key === "disk_crit_pct" && typeof v.pct === "number") s.diskCritPct = v.pct;
    if (r.key === "comm_stale_hours" && typeof v.hours === "number") s.commStaleHours = v.hours;
    if (r.key === "comm_offline_hours" && typeof v.hours === "number") s.commOfflineHours = v.hours;
    if (r.key === "update_age_buckets" && Array.isArray(v.buckets))
      s.updateAgeBuckets = v.buckets as number[];
    if (r.key === "sec_update_max_age_days" && typeof v.days === "number")
      s.secUpdateMaxAgeDays = v.days;
    if (r.key === "reboot_max_hours" && typeof v.hours === "number") s.rebootMaxHours = v.hours;
    if (r.key === "hw_min_ram_gb" && typeof v.gb === "number") s.hwMinRamGb = v.gb;
    if (r.key === "hw_min_disk_gb" && typeof v.gb === "number") s.hwMinDiskGb = v.gb;
  }
  return s;
}

export async function fetchRiskWeights(): Promise<RiskWeight[]> {
  const { data, error } = await supabase
    .from("endpoint_risk_weights")
    .select("*")
    .order("weight", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as RiskWeight[];
}

export async function updateSetting(key: string, value: Record<string, unknown>) {
  const { error } = await supabase
    .from("endpoint_analytics_settings")
    .update({ value, updated_at: new Date().toISOString() })
    .eq("key", key);
  if (error) throw error;
}

export async function updateRiskWeight(factor: string, patch: Partial<RiskWeight>) {
  const { error } = await supabase.from("endpoint_risk_weights").update(patch).eq("factor", factor);
  if (error) throw error;
}

const ANALYTICS_SELECT =
  "id,hostname,os_name,os_build,manufacturer,model,device_type,cpu_model,ram_total_mb,business_unit_id,asset_id,agent_status,comm_status,last_seen_at,last_boot_at,pending_updates_count,critical_updates_count,failed_updates_count,reboot_pending,min_free_pct,business_units(name)";

export async function fetchAnalyticsEndpoints(businessUnitId?: string, limit = 2000) {
  let q = supabase
    .from("endpoints")
    .select(ANALYTICS_SELECT)
    .eq("agent_status", "active")
    .order("hostname")
    .limit(limit);
  if (businessUnitId) q = q.eq("business_unit_id", businessUnitId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as (Endpoint & { business_units?: { name: string } | null })[];
}

export async function fetchAnalyticsEndpointsPage(
  businessUnitId?: string,
  pagination: PaginationParams = {}
): Promise<PaginatedResult<Endpoint & { business_units?: { name: string } | null }>> {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let q = supabase
    .from("endpoints")
    .select(ANALYTICS_SELECT, { count: "exact" })
    .eq("agent_status", "active")
    .order("hostname")
    .range(from, to);
  if (businessUnitId) q = q.eq("business_unit_id", businessUnitId);

  const { data, error, count } = await q;
  if (error) throw error;
  return buildPaginatedResult(
    (data ?? []) as unknown as Endpoint & { business_units?: { name: string } | null },
    count ?? 0,
    page,
    pageSize
  );
}

export async function fetchBuCoverage() {
  const { data, error } = await supabase
    .from("v_endpoint_bu_coverage")
    .select("*")
    .order("business_unit");
  if (error) throw error;
  return data ?? [];
}

export async function fetchBuCoveragePage(
  pagination: PaginationParams = {}
): Promise<PaginatedResult<Record<string, unknown>>> {
  const { page, pageSize, from, to } = normalizePagination(pagination);
  const { data, error, count } = await supabase
    .from("v_endpoint_bu_coverage")
    .select("*", { count: "exact" })
    .order("business_unit")
    .range(from, to);
  if (error) throw error;
  return buildPaginatedResult(data ?? [], count ?? 0, page, pageSize);
}

export async function fetchCompliance() {
  const { data, error } = await supabase
    .from("v_endpoint_compliance")
    .select("*")
    .order("business_unit");
  if (error) throw error;
  return data ?? [];
}

export async function fetchCompliancePage(
  pagination: PaginationParams = {}
): Promise<PaginatedResult<Record<string, unknown>>> {
  const { page, pageSize, from, to } = normalizePagination(pagination);
  const { data, error, count } = await supabase
    .from("v_endpoint_compliance")
    .select("*", { count: "exact" })
    .order("business_unit")
    .range(from, to);
  if (error) throw error;
  return buildPaginatedResult(data ?? [], count ?? 0, page, pageSize);
}

export async function fetchUpdatesAge() {
  const { data, error } = await supabase
    .from("v_endpoint_updates_age")
    .select("*")
    .order("equipos", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}

export async function fetchUpdatesAgePage(
  pagination: PaginationParams = {}
): Promise<PaginatedResult<Record<string, unknown>>> {
  const { page, pageSize, from, to } = normalizePagination(pagination);
  const { data, error, count } = await supabase
    .from("v_endpoint_updates_age")
    .select("*", { count: "exact" })
    .order("equipos", { ascending: false })
    .range(from, to);
  if (error) throw error;
  return buildPaginatedResult(data ?? [], count ?? 0, page, pageSize);
}

export async function fetchOpenAlertsCount(businessUnitId?: string): Promise<number> {
  // Conteo exacto sin traer filas (head=true). Con filtro de sucursal se resuelve
  // primero el conjunto de endpoints (≤2000, paginado en servidor si crece).
  if (!businessUnitId) {
    const { count, error } = await supabase
      .from("endpoint_alerts")
      .select("id", { count: "exact", head: true })
      .eq("status", "open");
    if (error) throw error;
    return count ?? 0;
  }
  const { data: eps } = await supabase
    .from("endpoints")
    .select("id")
    .eq("business_unit_id", businessUnitId)
    .limit(2000);
  const ids = (eps ?? []).map((e: { id: string }) => e.id);
  if (ids.length === 0) return 0;
  const { count, error } = await supabase
    .from("endpoint_alerts")
    .select("id", { count: "exact", head: true })
    .eq("status", "open")
    .in("endpoint_id", ids);
  if (error) throw error;
  return count ?? 0;
}

export async function fetchRegisteredAssetsCount(businessUnitId?: string): Promise<number> {
  let q = supabase.from("assets").select("id", { count: "exact", head: true });
  if (businessUnitId) q = q.eq("business_unit_id", businessUnitId);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

export async function fetchEndpointTicketsStats() {
  const { data, error } = await supabase
    .from("v_endpoint_ticket_stats")
    .select("*")
    .order("tickets_total", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export async function fetchEndpointTicketsStatsPage(
  pagination: PaginationParams = {}
): Promise<PaginatedResult<Record<string, unknown>>> {
  const { page, pageSize, from, to } = normalizePagination(pagination);
  const { data, error, count } = await supabase
    .from("v_endpoint_ticket_stats")
    .select("*", { count: "exact" })
    .order("tickets_total", { ascending: false })
    .range(from, to);
  if (error) throw error;
  return buildPaginatedResult(data ?? [], count ?? 0, page, pageSize);
}

/* ------------------------------------------------------------------ */
/* Exportación (respeta filtros aplicados por el llamador)              */
/* ------------------------------------------------------------------ */

export function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  const blob = new Blob([`\uFEFF${toCsv(rows)}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

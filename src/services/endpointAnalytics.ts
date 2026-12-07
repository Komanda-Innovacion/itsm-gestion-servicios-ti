/* Funciones puras de analítica de endpoints (sin E/S: testeables en node).
 * Re-exportadas por endpointAnalyticsService para compatibilidad. */
import type { Endpoint } from "@/types/endpoints";

export type { Endpoint };

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

export interface AnalyticsSettings {
  diskWarnPct: number;
  diskCritPct: number;
  commStaleHours: number;
  commOfflineHours: number;
  updateAgeBuckets: number[];
  secUpdateMaxAgeDays: number;
  rebootMaxHours: number;
  hwMinRamGb: number;
  hwMinDiskGb: number;
}

export const DEFAULT_SETTINGS: AnalyticsSettings = {
  diskWarnPct: 20,
  diskCritPct: 10,
  commStaleHours: 24,
  commOfflineHours: 72,
  updateAgeBuckets: [7, 14, 30],
  secUpdateMaxAgeDays: 14,
  rebootMaxHours: 72,
  hwMinRamGb: 8,
  hwMinDiskGb: 128,
};

export interface RiskWeight {
  factor: string;
  weight: number;
  threshold_json: Record<string, number>;
  label: string;
  kind: "confirmado" | "preventivo" | "informativo";
  enabled: boolean;
}

export interface RiskScore {
  endpointId: string;
  score: number;
  level: "alto" | "medio" | "bajo" | "sin_datos";
  factors: { factor: string; label: string; kind: string; points: number }[];
  missingData: boolean;
}

export type DataFreshness = "actual" | "antiguo" | "desconocido";

export interface ExtendedKpis {
  total: number;
  ok: number;
  stale: number;
  offline: number;
  neverSeen: number;
  coveragePct: number | null;
  pendingUpdates: number;
  criticalUpdates: number;
  openAlerts: number;
  lowDisk: number;
  installErrors: number;
  rebootPending: number;
  compliancePct: number | null;
  /** Variación en puntos porcentuales vs periodo anterior (null = sin datos). */
  deltas: Record<string, number | null>;
  /** ISO de la medición más reciente usada. */
  asOf: string | null;
}

/* ------------------------------------------------------------------ */
/* Funciones puras (testeables, sin E/S)                               */
/* ------------------------------------------------------------------ */

/** Clasifica un OS en los grupos del §4A sin inventar ediciones. */
export function classifyOs(
  osName: string | null,
): "Windows 11" | "Windows 10" | "Windows Server" | "Otro" | "Desconocido" {
  if (!osName) return "Desconocido";
  const n = osName.toLowerCase();
  if (n.includes("server")) return "Windows Server";
  if (n.includes("windows 11")) return "Windows 11";
  if (n.includes("windows 10")) return "Windows 10";
  return "Otro";
}

/** Estado del disco según umbrales configurables. */
export function diskState(
  freePct: number | null | undefined,
  s: AnalyticsSettings,
): DataFreshness | "normal" | "advertencia" | "critico" {
  if (freePct == null || Number.isNaN(freePct)) return "desconocido";
  if (freePct < s.diskCritPct) return "critico";
  if (freePct < s.diskWarnPct) return "advertencia";
  return "normal";
}

/** Frescura del reporte según horas configurables y frecuencia del agente. */
export function commBucket(
  lastSeenAt: string | null,
  s: AnalyticsSettings,
  now = Date.now(),
): "reciente" | "atrasado" | "sin_comunicacion" | "nunca" | "desconocido" {
  if (!lastSeenAt) return "nunca";
  const t = new Date(lastSeenAt).getTime();
  if (Number.isNaN(t)) return "desconocido";
  const h = (now - t) / 3_600_000;
  if (h < 0) return "desconocido";
  if (h <= s.commStaleHours) return "reciente";
  if (h <= s.commOfflineHours) return "atrasado";
  return "sin_comunicacion";
}

/** Intervalo de antigüedad de un pendiente. buckets=[7,14,30] → "0-7d","8-14d","15-30d","30d+". */
export function ageBucket(refIso: string | null, buckets: number[], now = Date.now()): string {
  if (!refIso) return "desconocida";
  const t = new Date(refIso).getTime();
  if (Number.isNaN(t)) return "desconocida";
  const days = (now - t) / 86_400_000;
  if (days < 0) return "desconocida";
  if (days <= buckets[0]) return `0-${buckets[0]}d`;
  for (let i = 1; i < buckets.length; i++) {
    if (days <= buckets[i]) return `${buckets[i - 1] + 1}-${buckets[i]}d`;
  }
  return `${buckets[buckets.length - 1]}d+`;
}

/** ¿SO fuera de soporte general conocido? Solo versiones confirmadas, nunca inferido. */
export function osSupport(
  osName: string | null,
  osBuild: string | null,
): "soportado" | "fin_soporte" | "desconocido" {
  if (!osName) return "desconocido";
  const n = osName.toLowerCase();
  // Windows 10: fin de soporte general 14-oct-2025 (ESU aparte, requiere validación).
  if (n.includes("windows 10")) return "fin_soporte";
  if (n.includes("windows 11") || n.includes("server 2022") || n.includes("server 2025"))
    return "soportado";
  if (n.includes("server")) return "desconocido";
  void osBuild;
  return "desconocido";
}

export interface RiskInput {
  id: string;
  criticalUpdates: number;
  failedUpdates: number;
  osEol: boolean;
  minFreePct: number | null;
  rebootPending: boolean;
  commOk: boolean;
  openAlerts: number;
  hasReport: boolean;
}

/** Riesgo explicable 0-100. Sin reporte → sin_datos (nunca 0 engañoso). */
export function scoreRisk(
  e: RiskInput,
  weights: Pick<RiskWeight, "factor" | "weight" | "enabled">[],
  diskCritPct: number,
): RiskScore {
  if (!e.hasReport) {
    return { endpointId: e.id, score: 0, level: "sin_datos", factors: [], missingData: true };
  }
  const w = (f: string) => weights.find((x) => x.factor === f && x.enabled)?.weight ?? 0;
  const factors: RiskScore["factors"] = [];
  const add = (factor: string, label: string, kind: string, hit: boolean) => {
    const pts = hit ? w(factor) : 0;
    if (pts > 0) factors.push({ factor, label, kind, points: pts });
  };
  add("crit_updates", "Updates críticas pendientes", "confirmado", e.criticalUpdates > 0);
  add("install_errors", "Errores de instalación", "confirmado", e.failedUpdates > 0);
  add("os_eol", "SO fuera de soporte", "confirmado", e.osEol);
  add("low_disk", "Disco bajo", "preventivo", e.minFreePct != null && e.minFreePct < diskCritPct);
  add("reboot_pending", "Reinicio pendiente", "preventivo", e.rebootPending);
  add("offline", "Sin comunicación", "informativo", !e.commOk);
  add("open_alerts", "Alertas abiertas", "preventivo", e.openAlerts > 0);
  const score = Math.min(
    100,
    factors.reduce((a, f) => a + f.points, 0),
  );
  return {
    endpointId: e.id,
    score,
    level: score >= 50 ? "alto" : score >= 25 ? "medio" : "bajo",
    factors,
    missingData: e.minFreePct == null,
  };
}

/** CSV con BOM-agnóstico (el BOM lo añade downloadCsv). Escapa comas, comillas y saltos. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v == null ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join(
    "\n",
  );
}

/** KPIs extendidos desde filas planas (denominadores documentados en docs/endpoint-kpis.md). */
export function computeExtendedKpis(
  rows: {
    comm_status: string | null;
    pending_updates_count: number | null;
    critical_updates_count: number | null;
    failed_updates_count: number | null;
    reboot_pending: boolean | null;
    min_free_pct: number | null;
    last_seen_at: string | null;
    agent_status: string | null;
  }[],
  openAlerts: number,
  prev: { total: number; ok: number; pendingUpdates: number } | null,
  registeredAssets: number | null,
  asOf: string | null,
): ExtendedKpis {
  const valid = rows.filter((r) => r.agent_status === "active");
  const total = valid.length;
  const ok = valid.filter((r) => r.comm_status === "ok").length;
  const stale = valid.filter((r) => r.comm_status === "stale").length;
  const offline = valid.filter((r) => r.comm_status === "offline").length;
  const neverSeen = valid.filter((r) => !r.comm_status || r.comm_status === "never_seen").length;
  const pendingUpdates = valid.filter((r) => (r.pending_updates_count ?? 0) > 0).length;
  const criticalUpdates = valid.filter((r) => (r.critical_updates_count ?? 0) > 0).length;
  const installErrors = valid.filter((r) => (r.failed_updates_count ?? 0) > 0).length;
  const rebootPending = valid.filter((r) => r.reboot_pending).length;
  const lowDisk = valid.filter(
    (r) => r.min_free_pct != null && r.min_free_pct < DEFAULT_SETTINGS.diskCritPct,
  ).length;
  const compliant = valid.filter(
    (r) => r.comm_status === "ok" && (r.pending_updates_count ?? 0) === 0,
  ).length;
  const d = (cur: number, p: number | undefined, base: number | undefined): number | null => {
    if (p == null || base == null || base === 0) return null;
    return Math.round(((cur - p) / base) * 1000) / 10;
  };
  return {
    total,
    ok,
    stale,
    offline,
    neverSeen,
    coveragePct:
      registeredAssets && registeredAssets > 0
        ? Math.round((total / registeredAssets) * 1000) / 10
        : null,
    pendingUpdates,
    criticalUpdates,
    openAlerts,
    lowDisk,
    installErrors,
    rebootPending,
    compliancePct: total ? Math.round((compliant / total) * 1000) / 10 : null,
    deltas: {
      total: prev ? d(total, prev.total, prev.total) : null,
      ok: prev ? d(ok, prev.ok, prev.total) : null,
      pendingUpdates: prev ? d(pendingUpdates, prev.pendingUpdates, prev.total) : null,
    },
    asOf,
  };
}

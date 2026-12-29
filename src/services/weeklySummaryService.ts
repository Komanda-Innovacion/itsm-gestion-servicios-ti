import { supabase } from "@/integrations/supabase/client";
import type {
  AgingMetrics,
  ClientActivityMetrics,
  OverdueMetrics,
  RecurringMetrics,
  SlaSummary,
} from "@/types/emailReports";

// Nota: las tablas weekly_summary_* se acceden vía `any` (igual que
// factura_email_destinatarios en Settings.tsx) para no tocar los tipos
// generados de Supabase (src/types/database.ts / integrations/supabase/types.ts).
// oxlint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabase as any;

export type ReportSections = Record<string, boolean>;

export const DEFAULT_REPORT_SECTIONS: ReportSections = {
  executive_summary: true, kpis: true, tickets: true, backlog: true,
  sla: true, response_times: true, priority_distribution: true, client_activity: true,
  overdue: true, aging: true, recurring_incidents: true, daily_activity: true,
  maintenance: true, toner: true, purchases: true, csat: true, agreements: true,
};

export interface WeeklySummarySettings {
  enabled: boolean;
  sections: ReportSections;
}

export interface WeeklySummaryRecipient {
  id: string;
  email: string;
  nombre: string;
  activo: boolean;
  receives_weekly: boolean;
  receives_monthly: boolean;
}

export type RecipientReportMode = "both" | "weekly" | "monthly";

const modeToFlags = (mode: RecipientReportMode) => ({
  receives_weekly: mode !== "monthly",
  receives_monthly: mode !== "weekly",
});

export interface WeeklySummaryAdmin {
  email: string;
  full_name: string | null;
}

export interface WeeklySummaryLog {
  id: string;
  week_start: string;
  week_end: string;
  recipients: string[];
  status: string;
  sent_count: number;
  failed_count: number;
  error: string | null;
  sent_at: string;
}

export interface WeeklySummaryStats {
  weekStart: string;
  weekEnd: string;
  ticketsCreated: number;
  ticketsResolved: number;
  backlog: number;
  backlogStart: number;
  mttrHours: number | null;
  avgRating: number | null;
  surveyCount: number;
  topCategories: Array<{ name: string; count: number }>;
  byPriority: Record<string, number>;
  byStatus: Record<string, number>;
  firstResponseHours: number | null;
  firstResponseCount: number;
  sla: SlaSummary;
  overdue: OverdueMetrics;
  aging: AgingMetrics;
  recurring: RecurringMetrics;
  clients: ClientActivityMetrics;
  maintenance: {
    executed: number;
    avgDurationMin: number | null;
    scheduled: number;
    completed: number;
    overdue: number;
  };
  toner: { changes: number; cost: number };
  purchases: { count: number; total: number };
  assetsNew: number;
  eos?: {
    semana: string;
    trimestre: string;
    metricas: Array<{
      nombre: string;
      valor: number | null;
      meta: number | null;
      unidad: string | null;
      enRojo: boolean;
    }>;
    metricasEnRojo: number;
    rocksEnRiesgo: string[];
  };
}

export const fetchWeeklySummarySettings = async (): Promise<WeeklySummarySettings> => {
  const { data, error } = await db()
    .from("weekly_summary_settings")
    .select("enabled, sections")
    .eq("id", 1)
    .single();
  if (error) throw error;
  const row = data as { enabled: boolean; sections?: ReportSections | null };
  return { enabled: row.enabled !== false, sections: { ...DEFAULT_REPORT_SECTIONS, ...(row.sections ?? {}) } };
};

export const updateWeeklySummarySettings = async (enabled: boolean): Promise<void> => {
  const { error } = await db().from("weekly_summary_settings").update({ enabled }).eq("id", 1);
  if (error) throw error;
};

export const updateWeeklySummarySections = async (sections: ReportSections): Promise<void> => {
  const { error } = await db().from("weekly_summary_settings").update({ sections }).eq("id", 1);
  if (error) throw error;
};

export const fetchWeeklySummaryRecipients = async (): Promise<WeeklySummaryRecipient[]> => {
  const { data, error } = await db()
    .from("weekly_summary_recipients")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as WeeklySummaryRecipient[];
};

export const addWeeklySummaryRecipient = async (
  email: string,
  nombre: string,
  mode: RecipientReportMode = "both",
): Promise<void> => {
  const { error } = await db()
    .from("weekly_summary_recipients")
    .insert({ email, nombre, activo: true, ...modeToFlags(mode) });
  if (error) throw error;
};

export const setWeeklySummaryRecipientReports = async (
  id: string,
  mode: RecipientReportMode,
): Promise<void> => {
  const { error } = await db()
    .from("weekly_summary_recipients")
    .update(modeToFlags(mode))
    .eq("id", id);
  if (error) throw error;
};

export const toggleWeeklySummaryRecipient = async (id: string, activo: boolean): Promise<void> => {
  const { error } = await db().from("weekly_summary_recipients").update({ activo }).eq("id", id);
  if (error) throw error;
};

export const deleteWeeklySummaryRecipient = async (id: string): Promise<void> => {
  const { error } = await db().from("weekly_summary_recipients").delete().eq("id", id);
  if (error) throw error;
};

export const fetchWeeklySummaryAdmins = async (): Promise<WeeklySummaryAdmin[]> => {
  const { data, error } = await db()
    .from("profiles")
    .select("username, full_name, is_active")
    .in("role", ["admin", "owner"])
    .order("full_name");
  if (error) throw error;
  return (
    (data ?? []) as Array<{
      username: string | null;
      full_name: string | null;
      is_active: boolean | null;
    }>
  )
    .filter((p) => p.is_active !== false && (p.username ?? "").includes("@"))
    .map((p) => ({ email: (p.username ?? "").toLowerCase(), full_name: p.full_name }));
};

export const fetchWeeklySummaryLogs = async (): Promise<WeeklySummaryLog[]> => {
  const { data, error } = await db()
    .from("weekly_summary_logs")
    .select(
      "id, week_start, week_end, recipients, status, sent_count, failed_count, error, sent_at",
    )
    .order("sent_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []) as WeeklySummaryLog[];
};

export const previewWeeklySummary = async (): Promise<{
  stats: WeeklySummaryStats;
  html: string;
}> => {
  const { data, error } = await supabase.functions.invoke("send-weekly-summary", {
    body: { trigger: "manual", preview: true },
  });
  if (error) throw error;
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as { stats: WeeklySummaryStats; html: string };
};

export const sendWeeklySummaryNow = async (): Promise<{ sent: number; failed: number }> => {
  const { data, error } = await supabase.functions.invoke("send-weekly-summary", {
    body: { trigger: "manual", force: true },
  });
  if (error) throw error;
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as { sent: number; failed: number };
};

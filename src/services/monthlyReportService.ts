import { supabase } from "@/integrations/supabase/client";
import type {
  AgingMetrics,
  ClientActivityMetrics,
  OverdueMetrics,
  RecurringMetrics,
  SlaSummary,
} from "@/types/emailReports";

// Nota: las tablas monthly_report_* se acceden vía `any` (mismo patrón que
// weeklySummaryService) para no tocar los tipos generados de Supabase.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = () => supabase as any;

export type ReportSections = Record<string, boolean>;

export const DEFAULT_REPORT_SECTIONS: ReportSections = {
  executive_summary: true, kpis: true, tickets: true, backlog: true,
  sla: true, response_times: true, priority_distribution: true, client_activity: true,
  overdue: true, aging: true, recurring_incidents: true, daily_activity: true,
  maintenance: true, toner: true, purchases: true, csat: true, agreements: true,
};

export interface MonthlyReportSettings {
  enabled: boolean;
  sections: ReportSections;
}

export interface MonthlyReportLog {
  id: string;
  month_start: string;
  month_end: string;
  recipients: string[];
  status: string;
  sent_count: number;
  failed_count: number;
  error: string | null;
  sent_at: string;
}

export interface MonthlyReportStats {
  monthStart: string;
  monthEnd: string;
  monthLabel: string;
  ticketsCreated: number;
  ticketsResolved: number;
  backlog: number;
  backlogStart: number;
  mttrHours: number | null;
  avgRating: number | null;
  surveyCount: number;
  topCategories: Array<{ name: string; count: number }>;
  byPriority: Record<string, number>;
  firstResponseHours: number | null;
  firstResponseCount: number;
  sla: SlaSummary;
  overdue: OverdueMetrics;
  aging: AgingMetrics;
  recurring: RecurringMetrics;
  clients: ClientActivityMetrics;
  weeklyBreakdown: Array<{ label: string; created: number; resolved: number }>;
  trend: Array<{ ym: string; created: number; resolved: number }>;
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
  prev: {
    monthStart: string;
    ticketsCreated: number;
    ticketsResolved: number;
    maintenance: number;
    tonerChanges: number;
    tonerCost: number;
    purchCount: number;
    purchTotal: number;
  };
}

export const fetchMonthlyReportSettings = async (): Promise<MonthlyReportSettings> => {
  const { data, error } = await db()
    .from("monthly_report_settings")
    .select("enabled, sections")
    .eq("id", 1)
    .single();
  if (error) throw error;
  const row = data as { enabled: boolean; sections?: ReportSections | null };
  return { enabled: row.enabled !== false, sections: { ...DEFAULT_REPORT_SECTIONS, ...(row.sections ?? {}) } };
};

export const updateMonthlyReportSettings = async (enabled: boolean): Promise<void> => {
  const { error } = await db().from("monthly_report_settings").update({ enabled }).eq("id", 1);
  if (error) throw error;
};

export const updateMonthlyReportSections = async (sections: ReportSections): Promise<void> => {
  const { error } = await db().from("monthly_report_settings").update({ sections }).eq("id", 1);
  if (error) throw error;
};

export const fetchMonthlyReportLogs = async (): Promise<MonthlyReportLog[]> => {
  const { data, error } = await db()
    .from("monthly_report_logs")
    .select(
      "id, month_start, month_end, recipients, status, sent_count, failed_count, error, sent_at",
    )
    .order("sent_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []) as MonthlyReportLog[];
};

export const previewMonthlyReport = async (): Promise<{
  stats: MonthlyReportStats;
  html: string;
}> => {
  const { data, error } = await supabase.functions.invoke("send-monthly-report", {
    body: { trigger: "manual", preview: true },
  });
  if (error) throw error;
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as { stats: MonthlyReportStats; html: string };
};

export const sendMonthlyReportNow = async (): Promise<{ sent: number; failed: number }> => {
  const { data, error } = await supabase.functions.invoke("send-monthly-report", {
    body: { trigger: "manual", force: true },
  });
  if (error) throw error;
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as { sent: number; failed: number };
};

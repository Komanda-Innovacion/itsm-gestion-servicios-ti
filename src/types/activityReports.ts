export type ActivityReportStatus = "borrador" | "enviado";

export interface ActivityReportTemplate {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ActivityReportTemplateItem {
  id: string;
  template_id: string;
  title: string;
  description: string | null;
  position: number;
  created_at: string;
}

export interface DailyActivityReport {
  id: string;
  user_id: string;
  report_date: string;
  status: ActivityReportStatus;
  summary: string | null;
  template_id: string | null;
  created_at: string;
  updated_at: string;
  // Joined data
  user_profile?: { id: string; full_name: string | null };
  template?: { id: string; name: string };
  items?: DailyActivityReportItem[];
  photos?: DailyActivityReportPhoto[];
}

export interface DailyActivityReportItem {
  id: string;
  report_id: string;
  template_item_id: string | null;
  title: string;
  position: number;
  completed: boolean;
  comment: string | null;
  created_at: string;
}

export interface DailyActivityReportPhoto {
  id: string;
  report_id: string;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_at: string;
}

export interface ActivityReportItemInput {
  template_item_id: string | null;
  title: string;
  position: number;
  completed: boolean;
  comment: string | null;
}

export interface SaveActivityReportInput {
  user_id: string;
  report_date: string;
  status: ActivityReportStatus;
  summary: string;
  template_id?: string | null;
  items: ActivityReportItemInput[];
}

export interface WeeklyReportSummary {
  weekStart: string;
  weekEnd: string;
  userId?: string;
  userName?: string;
  totalReports: number;
  sentReports: number;
  draftReports: number;
  totalChecklistItems: number;
  completedChecklistItems: number;
  completionRate: number;
  summaries: { date: string; user: string; text: string }[];
  totalPhotos: number;
  dailyReports: DailyActivityReport[];
}

export type ExportFormat = "pdf" | "excel" | "html";

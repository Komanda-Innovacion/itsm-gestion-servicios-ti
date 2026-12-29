/**
 * Tipos para el sistema de Log de Auditoría Transversal
 */

export type AuditAction =
  | "CREATE"
  | "READ"
  | "UPDATE"
  | "DELETE"
  | "LOGIN"
  | "LOGOUT"
  | "LOGIN_FAILED"
  | "EXPORT"
  | "PRINT"
  | "ASSIGN"
  | "APPROVE"
  | "REJECT"
  | "RESTORE"
  | "TRANSFER_REQUESTED"
  | "TRANSFER_APPROVED"
  | "TRANSFER_REJECTED"
  | "TRANSFER_EXECUTED"
  | "TRANSFER_COMPLETED"
  | "TRANSFER_CANCELLED"
  | "REVEAL"
  | "COPY"
  | "SHARE"
  | "IMAP_SYNC"
  | "IMAP_SYNC_FAILED"
  | "IMAP_CONNECTIVITY_TEST"
  | "IMAP_MESSAGE_ERROR"
  | "IMAP_MESSAGE_REJECTED";

export type AuditSeverity = "INFO" | "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type AuditModule =
  | "inventory"
  | "purchases"
  | "toner"
  | "helpdesk"
  | "maintenance"
  | "management"
  | "servicios"
  | "configuration"
  | "auth"
  | "system"
  | "password_vault"
  | "imap"
  | "usuarios";

export type AuditOutcome = "success" | "failure";

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  timezone: string;
  user_id: number;
  username: string;
  user_role: string;
  user_ip: string | null;
  user_agent: string | null;
  session_id: string | null;
  action: AuditAction;
  module: AuditModule;
  entity_type: string;
  entity_id: string | null;
  entity_description: string | null;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  change_reason: string | null;
  severity: AuditSeverity;
  is_sensitive: boolean;
  correlation_id: string | null;
  application_version: string | null;
  additional_data: Record<string, unknown> | null;
}

export interface AuditEventInput {
  action: AuditAction;
  module: AuditModule;
  entity_type: string;
  entity_id?: string | number | null;
  entity_description?: string | null;
  field_name?: string | null;
  old_value?: unknown;
  new_value?: unknown;
  change_reason?: string | null;
  severity?: AuditSeverity;
  is_sensitive?: boolean;
  correlation_id?: string | null;
  application_version?: string;
  additional_data?: Record<string, unknown>;
}

export interface AuditSearchFilters {
  start_date?: string;
  end_date?: string;
  user_id?: number;
  username?: string;
  role?: string;
  action?: AuditAction;
  module?: AuditModule;
  entity_type?: string;
  entity_id?: string;
  severity?: AuditSeverity;
  correlation_id?: string;
  search?: string;
  outcome?: AuditOutcome;
}

export interface AuditConfig {
  id: number;
  retention_days: number;
  is_immutable: boolean;
  track_reads: boolean;
  auto_export_enabled: boolean;
  auto_export_period: "daily" | "weekly" | "monthly";
  alert_email: string | null;
  enable_real_time: boolean;
  sensitive_fields: string[];
  /** El webhook solo lo lee la Edge Function con service_role. */
  slack_webhook_url?: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface AuditMetrics {
  total_today: number;
  critical_today: number;
  top_users: Array<{ username: string; count: number }>;
  module_distribution: Array<{ module: string; count: number }>;
  severity_distribution: Array<{ severity: AuditSeverity; count: number }>;
}

export type ImapRunStatus = "running" | "ok" | "partial" | "error" | "cold";

export interface ImapRun {
  id: string;
  started_at: string;
  finished_at: string | null;
  status: ImapRunStatus;
  mailbox: string;
  uidvalidity: number | null;
  from_uid: number | null;
  to_uid: number | null;
  uidnext_observed: number | null;
  messages_found: number;
  messages_processed: number;
  tickets_created: number;
  comments_created: number;
  skipped: number;
  errors: number;
  attachments_processed: number;
  duration_ms: number | null;
  error_message: string | null;
}

export interface ImapCursor {
  mailbox: string;
  host: string;
  port: number;
  username: string;
  uidvalidity: number | null;
  last_processed_uid: number;
  is_initialized: boolean;
  uidnext_observed: number | null;
  last_examined_at: string | null;
  last_success_at: string | null;
  consecutive_errors: number;
  last_error: string | null;
  last_error_at: string | null;
  updated_at: string;
}

export interface AuditImapJob {
  jobname: string;
  schedule: string;
  active: boolean;
}

export interface AuditImapStatus {
  cursor: ImapCursor | null;
  runs: ImapRun[];
  job: AuditImapJob | null;
  last_cron_run: Record<string, unknown> | null;
  server_time: string;
}

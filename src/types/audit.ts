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
  | "SHARE";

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
  | "password_vault";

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
  entity_id: number | null;
  entity_description: string | null;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  change_reason: string | null;
  severity: AuditSeverity;
  is_sensitive: boolean;
  correlation_id: string | null;
  application_version: string | null;
  additional_data: Record<string, any> | null;
}

export interface AuditEventInput {
  action: AuditAction;
  module: AuditModule;
  entity_type: string;
  entity_id?: number | null;
  entity_description?: string | null;
  field_name?: string | null;
  old_value?: any;
  new_value?: any;
  change_reason?: string | null;
  severity?: AuditSeverity;
  is_sensitive?: boolean;
  correlation_id?: string | null;
  application_version?: string;
  additional_data?: Record<string, any>;
}

export interface AuditSearchFilters {
  start_date?: string;
  end_date?: string;
  user_id?: number;
  username?: string;
  action?: AuditAction;
  module?: AuditModule;
  entity_type?: string;
  entity_id?: number;
  severity?: AuditSeverity;
  correlation_id?: string;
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
  slack_webhook_url: string | null;
  updated_at: string | null;
  updated_by: number | null;
}

export interface AuditMetrics {
  total_today: number;
  critical_today: number;
  top_users: Array<{ username: string; count: number }>;
  module_distribution: Array<{ module: string; count: number }>;
  severity_distribution: Array<{ severity: AuditSeverity; count: number }>;
}

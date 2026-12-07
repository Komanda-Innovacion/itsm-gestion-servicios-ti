export type EndpointDeviceType = "workstation" | "laptop" | "server" | "pos" | "other";
export type EndpointCommStatus = "ok" | "stale" | "offline" | "never_seen";
export type EndpointAgentStatus = "active" | "disabled" | "revoked" | "pending_review";

export interface Endpoint {
  id: string;
  agent_id: string;
  hostname: string;
  serial_number: string | null;
  manufacturer: string | null;
  model: string | null;
  os_name: string | null;
  os_edition: string | null;
  os_version: string | null;
  os_build: string | null;
  os_arch: string | null;
  device_type: EndpointDeviceType;
  cpu_model: string | null;
  cpu_cores: number | null;
  cpu_threads: number | null;
  ram_total_mb: number | null;
  ram_free_mb: number | null;
  business_unit_id: string | null;
  asset_id: string | null;
  assigned_to: string | null;
  agent_version: string | null;
  agent_status: EndpointAgentStatus;
  comm_status: EndpointCommStatus;
  last_seen_at: string | null;
  last_boot_at: string | null;
  last_collection_at: string | null;
  pending_updates_count: number;
  critical_updates_count: number;
  failed_updates_count: number;
  reboot_pending: boolean;
  min_free_pct: number | null;
  needs_review: boolean;
  review_reason: string | null;
  business_units?: { name: string } | null;
}

export interface EndpointDrive {
  drive_letter: string;
  label: string | null;
  total_gb: number | null;
  free_gb: number | null;
  used_pct: number | null;
  drive_type: string | null;
}

export interface EndpointUpdate {
  id: string;
  kb: string | null;
  title: string;
  classification: string | null;
  severity: string | null;
  published_at: string | null;
  detected_at: string;
  install_state: "pending" | "installed" | "failed" | "hidden" | "unknown";
  install_error: string | null;
  last_attempt_at: string | null;
  reboot_required: boolean;
  installed_at: string | null;
}

export interface EndpointAlert {
  id: string;
  rule_code: string;
  severity: string;
  status: string;
  observed_value: string | null;
  threshold_value: string | null;
  first_seen_at: string;
  last_seen_at: string;
  ticket_id: string | null;
}

export interface EndpointRule {
  id: string;
  rule_code: string;
  name: string;
  description: string | null;
  threshold_json: Record<string, unknown>;
  persistence_minutes: number;
  severity: string;
  ticket_priority: string;
  category_id: string | null;
  auto_ticket: boolean;
  immediate_security: boolean;
  enabled: boolean;
}

export interface EndpointRuleExecution {
  id: string;
  executed_at: string;
  rule_code: string;
  endpoint_id: string | null;
  condition_summary: string;
  action: string;
  ticket_id: string | null;
  detail: string | null;
  success: boolean;
}

export interface EndpointsKpis {
  total: number;
  ok: number;
  stale: number;
  offline: number;
  pendingUpdates: number;
  criticalUpdates: number;
  lowDisk: number;
  perfAlerts: number;
  installErrors: number;
  rebootPending: number;
  compliancePct: number | null;
}

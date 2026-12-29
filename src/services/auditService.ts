import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import {
  AuditEventInput,
  AuditLogEntry,
  AuditSearchFilters,
  AuditConfig,
  AuditMetrics,
  AuditSeverity,
  AuditImapStatus,
} from "@/types/audit";
import {
  describeAuditEntry,
  formatAuditValue,
  labelAction,
  labelEntityType,
  labelField,
  labelModule,
  labelRole,
  labelSeverity,
} from "@/lib/auditCatalog";

const CONFIG_COLUMNS =
  "id, retention_days, is_immutable, track_reads, auto_export_enabled, auto_export_period, alert_email, enable_real_time, sensitive_fields, updated_at, updated_by";

const FAILED_ACTIONS = [
  "LOGIN_FAILED",
  "IMAP_SYNC_FAILED",
  "IMAP_MESSAGE_ERROR",
  "IMAP_MESSAGE_REJECTED",
  "REJECT",
] as const;

let configCache: { value: AuditConfig; timestamp: number } | null = null;
const CONFIG_CACHE_TTL = 60_000;

export function clearAuditConfigCache(): void {
  configCache = null;
}

async function fetchConfig(): Promise<AuditConfig | null> {
  if (configCache && Date.now() - configCache.timestamp < CONFIG_CACHE_TTL) {
    return configCache.value;
  }

  const { data, error } = await supabase
    .from("audit_config")
    .select(CONFIG_COLUMNS)
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message || "No se pudo leer la configuración de auditoría");
  }
  if (!data) return null;

  const config = data as unknown as AuditConfig;
  configCache = { value: config, timestamp: Date.now() };
  return config;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const escaped = String(value).replace(/"/g, '""');
  return `"${escaped}"`;
}

export const AuditService = {
  /**
   * Registra un evento de auditoría mediante la función segura del servidor.
   * El servidor deriva la persona desde la sesión, calcula la severidad,
   * aplica la redacción de campos sensibles y respeta track_reads.
   */
  async logEvent(
    event: AuditEventInput,
    userContext?: {
      user_id?: number;
      username?: string;
      user_role?: string;
      user_ip?: string;
      user_agent?: string;
      session_id?: string;
    },
  ): Promise<AuditLogEntry | null> {
    try {
      const payload: Record<string, unknown> = {
        action: event.action,
        module: event.module,
        entity_type: event.entity_type,
        entity_id: event.entity_id ?? null,
        entity_description: event.entity_description ?? null,
        field_name: event.field_name ?? null,
        old_value: event.old_value ?? null,
        new_value: event.new_value ?? null,
        change_reason: event.change_reason ?? null,
        severity: event.severity ?? null,
        is_sensitive: event.is_sensitive ?? false,
        correlation_id: event.correlation_id ?? null,
        application_version: event.application_version ?? import.meta.env.VITE_APP_VERSION ?? "V3.09",
        additional_data: event.additional_data ?? null,
        user_ip: userContext?.user_ip ?? null,
        user_agent:
          userContext?.user_agent ??
          (typeof navigator !== "undefined" ? navigator.userAgent : null),
        session_id: userContext?.session_id ?? null,
      };

      const { data, error } = await supabase.rpc("log_audit_event", {
        p_event: payload as unknown as Json,
      });

      if (error) {
        console.error("No se pudo registrar el evento de auditoría:", error.message);
        return null;
      }
      if (!data) return null;

      const entry = data as unknown as AuditLogEntry;

      // Las alertas críticas las resuelve la Edge Function leyendo el evento
      // y la configuración desde el servidor (el webhook no sale al cliente).
      if (entry.severity === "CRITICAL") {
        void this.notifyCritical(entry).catch(() => undefined);
      }

      return entry;
    } catch (err) {
      console.error("Error al registrar evento de auditoría:", err);
      return null;
    }
  },

  /**
   * Solicita el envío de alerta de un evento crítico. La Edge Function valida
   * el evento y lee la configuración (Slack/correo) con service_role.
   */
  async notifyCritical(entry: AuditLogEntry): Promise<void> {
    try {
      const { error } = await supabase.functions.invoke("send-audit-alert", {
        body: { entryId: entry.id },
      });
      if (error) {
        console.warn("No se pudo enviar la alerta de evento crítico:", error.message);
      }
    } catch (err) {
      console.warn("No se pudo enviar la alerta de evento crítico:", err);
    }
  },

  async getHistory(entityType: string, entityId: string | number): Promise<AuditLogEntry[]> {
    const id = String(entityId ?? "").trim();
    if (!entityType || !id) return [];

    const { data, error } = await supabase
      .from("audit_log")
      .select("*")
      .eq("entity_type", entityType)
      .eq("entity_id", id)
      .order("timestamp", { ascending: false })
      .limit(200);

    if (error) {
      throw new Error(error.message || "No se pudo consultar el historial del registro");
    }
    return (data ?? []) as AuditLogEntry[];
  },

  async search(filters: AuditSearchFilters, page = 1, pageSize = 50) {
    let query = supabase
      .from("audit_log")
      .select("*", { count: "exact" })
      .order("timestamp", { ascending: false });

    if (filters.start_date) query = query.gte("timestamp", filters.start_date);
    if (filters.end_date) query = query.lte("timestamp", filters.end_date);
    if (filters.user_id) query = query.eq("user_id", filters.user_id);
    if (filters.username) query = query.ilike("username", `%${filters.username.trim()}%`);
    if (filters.role) query = query.eq("user_role", filters.role);
    if (filters.action) query = query.eq("action", filters.action);
    if (filters.module) query = query.eq("module", filters.module);
    if (filters.entity_type) query = query.eq("entity_type", filters.entity_type);
    if (filters.entity_id) query = query.eq("entity_id", String(filters.entity_id).trim());
    if (filters.severity) query = query.eq("severity", filters.severity);
    if (filters.correlation_id) query = query.eq("correlation_id", filters.correlation_id);

    if (filters.outcome === "failure") {
      query = query.in("action", [...FAILED_ACTIONS]);
    } else if (filters.outcome === "success") {
      query = query.not("action", "in", `(${FAILED_ACTIONS.join(",")})`);
    }

    if (filters.search) {
      const term = filters.search
        .trim()
        .replace(/[,()]/g, " ")
        .replace(/\s+/g, " ")
        .slice(0, 80);
      if (term) {
        query = query.or(
          [
            `username.ilike.%${term}%`,
            `entity_description.ilike.%${term}%`,
            `change_reason.ilike.%${term}%`,
            `entity_type.ilike.%${term}%`,
            `entity_id.ilike.%${term}%`,
            `field_name.ilike.%${term}%`,
            `old_value.ilike.%${term}%`,
            `new_value.ilike.%${term}%`,
          ].join(","),
        );
      }
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) {
      throw new Error(error.message || "No se pudo consultar el registro de auditoría");
    }
    return { data: (data ?? []) as AuditLogEntry[], count: count ?? 0 };
  },

  async exportCsv(filters: AuditSearchFilters): Promise<string> {
    const { data } = await this.search(filters, 1, 10000);
    if (data.length === 0) return "";

    const headers = [
      "Fecha",
      "Persona",
      "Rol",
      "Acción",
      "Módulo",
      "Submódulo",
      "Detalle",
      "Severidad",
      "Motivo",
      "Campo",
      "Valor anterior",
      "Valor nuevo",
    ];
    const rows = data.map((row) =>
      [
        new Date(row.timestamp).toLocaleString("es-MX"),
        row.username,
        labelRole(row.user_role),
        labelAction(row.action),
        labelModule(row.module),
        labelEntityType(row.entity_type),
        describeAuditEntry(row),
        labelSeverity(row.severity),
        row.change_reason ?? "",
        row.field_name ? labelField(row.field_name) : "",
        row.old_value ? formatAuditValue(row.field_name ?? undefined, row.old_value) : "",
        row.new_value ? formatAuditValue(row.field_name ?? undefined, row.new_value) : "",
      ]
        .map(csvCell)
        .join(","),
    );

    return [headers.map(csvCell).join(","), ...rows].join("\n");
  },

  async getMetrics(): Promise<AuditMetrics> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = today.toISOString();

    const { data, error } = await supabase
      .from("audit_log")
      .select("severity, username, module")
      .gte("timestamp", todayIso);

    if (error) {
      throw new Error(error.message || "No se pudieron calcular las métricas de auditoría");
    }

    const entries = (data ?? []) as Pick<AuditLogEntry, "severity" | "username" | "module">[];

    const userCount: Record<string, number> = {};
    const moduleCount: Record<string, number> = {};
    const severityCount: Record<string, number> = {};

    for (const e of entries) {
      userCount[e.username] = (userCount[e.username] ?? 0) + 1;
      moduleCount[e.module] = (moduleCount[e.module] ?? 0) + 1;
      severityCount[e.severity] = (severityCount[e.severity] ?? 0) + 1;
    }

    return {
      total_today: entries.length,
      critical_today: severityCount["CRITICAL"] ?? 0,
      top_users: Object.entries(userCount)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([username, count]) => ({ username, count })),
      module_distribution: Object.entries(moduleCount)
        .map(([module, count]) => ({ module, count }))
        .sort((a, b) => b.count - a.count),
      severity_distribution: Object.entries(severityCount).map(([severity, count]) => ({
        severity: severity as AuditSeverity,
        count,
      })),
    };
  },

  async getConfig(): Promise<AuditConfig | null> {
    return fetchConfig();
  },

  async updateConfig(updates: Partial<AuditConfig>): Promise<AuditConfig> {
    const changes: Record<string, unknown> = {};
    for (const key of [
      "retention_days",
      "is_immutable",
      "track_reads",
      "auto_export_enabled",
      "auto_export_period",
      "alert_email",
      "enable_real_time",
      "sensitive_fields",
      "slack_webhook_url",
    ] as const) {
      if (updates[key] !== undefined) {
        changes[key] = updates[key];
      }
    }

    const { data, error } = await supabase.rpc("update_audit_config", {
      p_changes: changes as unknown as Json,
    });

    if (error) {
      throw new Error(error.message || "No se pudo guardar la configuración de auditoría");
    }
    if (!data) {
      throw new Error("No se recibió la configuración actualizada");
    }

    configCache = null;
    return data as unknown as AuditConfig;
  },

  async getImapStatus(): Promise<AuditImapStatus> {
    const { data, error } = await supabase.rpc("obtener_auditoria_imap");
    if (error) {
      throw new Error(error.message || "No se pudo consultar el estado del correo IMAP");
    }
    if (!data) {
      throw new Error("No se recibió el estado del correo IMAP");
    }
    return data as unknown as AuditImapStatus;
  },

  computeDiff(
    oldObj: Record<string, unknown>,
    newObj: Record<string, unknown>,
    ignoreFields: string[] = [],
  ): Array<{ field: string; old: unknown; new: unknown }> {
    const diffs: Array<{ field: string; old: unknown; new: unknown }> = [];
    const allKeys = new Set([...Object.keys(oldObj), ...Object.keys(newObj)]);

    for (const key of allKeys) {
      if (ignoreFields.includes(key)) continue;
      if (JSON.stringify(oldObj[key]) !== JSON.stringify(newObj[key])) {
        diffs.push({ field: key, old: oldObj[key], new: newObj[key] });
      }
    }
    return diffs;
  },
};

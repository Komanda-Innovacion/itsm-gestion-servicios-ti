import { supabase } from "@/integrations/supabase/client";
import { fetchWithTimeout } from "@/utils/fetchWithTimeout";
import {
  AuditEventInput,
  AuditLogEntry,
  AuditSearchFilters,
  AuditConfig,
  AuditMetrics,
  AuditSeverity,
  AuditAction,
} from "@/types/audit";

/**
 * Detección automática de severidad según acción
 */
function detectSeverity(action: AuditAction): AuditSeverity {
  const criticalActions: AuditAction[] = ["DELETE", "REJECT", "RESTORE"];
  const highActions: AuditAction[] = [
    "LOGIN_FAILED",
    "EXPORT",
    "APPROVE",
    "ASSIGN",
    "TRANSFER_APPROVED",
    "TRANSFER_REJECTED",
    "TRANSFER_EXECUTED",
    "TRANSFER_COMPLETED",
  ];
  const mediumActions: AuditAction[] = [
    "UPDATE",
    "CREATE",
    "TRANSFER_REQUESTED",
    "TRANSFER_CANCELLED",
  ];

  if (criticalActions.includes(action)) return "CRITICAL";
  if (highActions.includes(action)) return "HIGH";
  if (mediumActions.includes(action)) return "MEDIUM";
  return "INFO";
}

/**
 * Convierte cualquier valor a string sanitizando
 */
function sanitizeValue(value: any, sensitiveFields: string[]): string | null {
  if (value === null || value === undefined) return null;

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  const str = String(value);
  for (const field of sensitiveFields) {
    if (str.toLowerCase().includes(field.toLowerCase())) {
      return "***REDACTED***";
    }
  }

  return str;
}

/**
 * Genera un correlation_id único
 */
function generateCorrelationId(): string {
  return `cid-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

/**
 * Cache de configuración para evitar consultas repetidas
 */
let configCache: { value: AuditConfig | null; timestamp: number } | null = null;
const CONFIG_CACHE_TTL = 60_000;

async function getConfig(): Promise<AuditConfig | null> {
  if (configCache && Date.now() - configCache.timestamp < CONFIG_CACHE_TTL) {
    return configCache.value;
  }

  try {
    const { data, error } = await supabase
      .from("audit_config")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("Error fetching audit_config:", error);
      return null;
    }

    configCache = { value: data as AuditConfig, timestamp: Date.now() };
    return configCache.value;
  } catch {
    return null;
  }
}

export const AuditService = {
  /**
   * Registra un evento de auditoría.
   * Sanitiza campos sensibles y dispara alertas si es CRITICAL.
   */
  async logEvent(
    event: AuditEventInput,
    userContext?: {
      user_id: number;
      username: string;
      user_role: string;
      user_ip?: string;
      user_agent?: string;
      session_id?: string;
    },
  ): Promise<AuditLogEntry | null> {
    try {
      const config = await getConfig();
      const sensitiveFields = config?.sensitive_fields ?? [];

      const severity = event.severity ?? detectSeverity(event.action);
      const isSensitive =
        event.is_sensitive ||
        sensitiveFields.some(
          (f) => event.field_name?.toLowerCase().includes(f.toLowerCase()) ?? false,
        );

      const payload = {
        user_id: userContext?.user_id ?? 0,
        username: userContext?.username ?? "system",
        user_role: userContext?.user_role ?? "system",
        user_ip: userContext?.user_ip ?? null,
        user_agent:
          userContext?.user_agent ??
          (typeof navigator !== "undefined" ? navigator.userAgent : null),
        session_id: userContext?.session_id ?? null,
        action: event.action,
        module: event.module,
        entity_type: event.entity_type,
        entity_id: event.entity_id ?? null,
        entity_description: event.entity_description ?? null,
        field_name: event.field_name ?? null,
        old_value: isSensitive ? "***REDACTED***" : sanitizeValue(event.old_value, sensitiveFields),
        new_value: isSensitive ? "***REDACTED***" : sanitizeValue(event.new_value, sensitiveFields),
        change_reason: event.change_reason ?? null,
        severity,
        is_sensitive: isSensitive,
        correlation_id: event.correlation_id ?? generateCorrelationId(),
        application_version:
          event.application_version ?? import.meta.env.VITE_APP_VERSION ?? "V3.09",
        additional_data: event.additional_data ?? null,
      };

      const { data, error } = await supabase.from("audit_log").insert(payload).select().single();

      if (error) {
        console.error("Audit log insert error:", error);
        return null;
      }

      // Disparar alertas si es CRITICAL (no bloquear UI)
      if (severity === "CRITICAL") {
        this.notifyCritical(data as AuditLogEntry).catch((err) =>
          console.error("Error sending critical notification:", err),
        );
      }

      return data as AuditLogEntry;
    } catch (err) {
      console.error("AuditService.logEvent failed:", err);
      return null;
    }
  },

  /**
   * Notifica evento CRITICAL vía Slack, email y push
   */
  async notifyCritical(entry: AuditLogEntry): Promise<void> {
    const config = await getConfig();
    const message =
      `🚨 *EVENTO CRÍTICO*\n` +
      `• Acción: \`${entry.action}\`\n` +
      `• Módulo: ${entry.module}\n` +
      `• Entidad: ${entry.entity_type}#${entry.entity_id ?? "N/A"}\n` +
      `• Usuario: ${entry.username} (${entry.user_role})\n` +
      `• Descripción: ${entry.entity_description ?? "N/A"}\n` +
      `• Cambio: ${entry.change_reason ?? "N/A"}\n` +
      `• Timestamp: ${new Date(entry.timestamp).toLocaleString("es-MX")}`;

    // Slack webhook
    if (config?.slack_webhook_url) {
      try {
        await fetchWithTimeout(config.slack_webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: message }),
        });
      } catch (e) {
        console.warn("Slack notify failed:", e);
      }
    }

    // Email alert
    if (config?.alert_email) {
      try {
        await supabase.functions
          .invoke("send-audit-alert", {
            body: { to: config.alert_email, entry, message },
          })
          .catch(() => undefined);
      } catch (e) {
        console.warn("Email alert failed:", e);
      }
    }

    // Push notification broadcast via realtime channel
    try {
      const channel = supabase.channel(`audit-critical-${entry.id}`);
      await channel.send({
        type: "broadcast",
        event: "critical",
        payload: { entry, message },
      });
      setTimeout(() => supabase.removeChannel(channel), 5000);
    } catch (e) {
      console.warn("Push broadcast failed:", e);
    }
  },

  /**
   * Obtener historial por entidad
   */
  async getHistory(entityType: string, entityId: number): Promise<AuditLogEntry[]> {
    const { data, error } = await supabase
      .from("audit_log")
      .select("*")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .order("timestamp", { ascending: false })
      .limit(200);

    if (error) {
      console.error("getHistory error:", error);
      return [];
    }
    return (data ?? []) as AuditLogEntry[];
  },

  /**
   * Búsqueda con filtros
   */
  async search(filters: AuditSearchFilters, page = 1, pageSize = 50) {
    let query = supabase
      .from("audit_log")
      .select("*", { count: "exact" })
      .order("timestamp", { ascending: false });

    if (filters.start_date) query = query.gte("timestamp", filters.start_date);
    if (filters.end_date) query = query.lte("timestamp", filters.end_date);
    if (filters.user_id) query = query.eq("user_id", filters.user_id);
    if (filters.username) query = query.ilike("username", `%${filters.username}%`);
    if (filters.action) query = query.eq("action", filters.action);
    if (filters.module) query = query.eq("module", filters.module);
    if (filters.entity_type) query = query.eq("entity_type", filters.entity_type);
    if (filters.entity_id) query = query.eq("entity_id", filters.entity_id);
    if (filters.severity) query = query.eq("severity", filters.severity);
    if (filters.correlation_id) query = query.eq("correlation_id", filters.correlation_id);

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;

    if (error) {
      console.error("search error:", error);
      return { data: [], count: 0 };
    }
    return { data: (data ?? []) as AuditLogEntry[], count: count ?? 0 };
  },

  /**
   * Exportar resultados en CSV
   */
  async exportCsv(filters: AuditSearchFilters): Promise<string> {
    const { data } = await this.search(filters, 1, 10000);
    if (data.length === 0) return "";

    const headers = [
      "id",
      "timestamp",
      "username",
      "user_role",
      "action",
      "module",
      "entity_type",
      "entity_id",
      "entity_description",
      "field_name",
      "old_value",
      "new_value",
      "severity",
      "correlation_id",
    ];
    const csv = [
      headers.join(","),
      ...data.map((row) =>
        headers
          .map((h) => {
            const v = (row as any)[h];
            if (v === null || v === undefined) return "";
            const s = String(v).replace(/"/g, '""');
            return `"${s}"`;
          })
          .join(","),
      ),
    ].join("\n");

    return csv;
  },

  /**
   * Obtener métricas del dashboard
   */
  async getMetrics(): Promise<AuditMetrics> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayIso = today.toISOString();

    const { data: todayData } = await supabase
      .from("audit_log")
      .select("severity, username, module")
      .gte("timestamp", todayIso);

    const entries = (todayData ?? []) as Pick<AuditLogEntry, "severity" | "username" | "module">[];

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

  /**
   * Obtener configuración actual
   */
  async getConfig(): Promise<AuditConfig | null> {
    return getConfig();
  },

  /**
   * Actualizar configuración (solo admin)
   */
  async updateConfig(updates: Partial<AuditConfig>): Promise<AuditConfig | null> {
    const { data, error } = await supabase
      .from("audit_config")
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1)
      .select()
      .single();

    if (error) {
      console.error("updateConfig error:", error);
      return null;
    }

    configCache = null; // invalidar cache
    return data as AuditConfig;
  },

  /**
   * Detección de cambios campo a campo (diff)
   */
  computeDiff(
    oldObj: Record<string, any>,
    newObj: Record<string, any>,
    ignoreFields: string[] = [],
  ): Array<{ field: string; old: any; new: any }> {
    const diffs: Array<{ field: string; old: any; new: any }> = [];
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

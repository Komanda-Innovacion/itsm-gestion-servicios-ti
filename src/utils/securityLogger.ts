import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";

export interface SecurityEvent {
  event_type:
    | "failed_login"
    | "suspicious_activity"
    | "unauthorized_access"
    | "data_access"
    | "password_change"
    | "profile_update"
    | "admin_action";
  user_id?: string;
  ip_address?: string;
  user_agent?: string;
  details: Record<string, any>;
  severity: "low" | "medium" | "high" | "critical";
}

export const logSecurityEvent = async (event: SecurityEvent): Promise<void> => {
  try {
    const clientInfo = getClientInfo();

    const { error } = await supabase.from("security_events").insert({
      user_id: event.user_id || null,
      event_type: event.event_type,
      ip_address: event.ip_address || clientInfo.ip_address,
      user_agent: event.user_agent || clientInfo.user_agent,
      details: event.details,
      severity: event.severity,
    });
  } catch {
    // El logger nunca debe interrumpir el flujo de la aplicación
  }
};

// Helper function to get client info
const getClientInfo = () => {
  return {
    ip_address: "client", // Browser can't access real IP
    user_agent: navigator.userAgent || "Unknown",
  };
};

export const logFailedLogin = async (email: string, error: string): Promise<void> => {
  await logSecurityEvent({
    event_type: "failed_login",
    details: { email, error, timestamp: nowUTC() },
    severity: "medium",
  });
};

export const logUnauthorizedAccess = async (
  resource: string,
  action: string,
  userId?: string,
): Promise<void> => {
  await logSecurityEvent({
    event_type: "unauthorized_access",
    user_id: userId,
    details: { resource, action, timestamp: nowUTC() },
    severity: "high",
  });
};

export const logSuspiciousActivity = async (
  activity: string,
  details: Record<string, any>,
  userId?: string,
): Promise<void> => {
  await logSecurityEvent({
    event_type: "suspicious_activity",
    user_id: userId,
    details: { activity, ...details, timestamp: nowUTC() },
    severity: "high",
  });
};

export const logPasswordChange = async (
  userId: string,
  isAdmin: boolean = false,
): Promise<void> => {
  await logSecurityEvent({
    event_type: "password_change",
    user_id: userId,
    details: {
      changed_by_admin: isAdmin,
      timestamp: nowUTC(),
    },
    severity: isAdmin ? "medium" : "low",
  });
};

export const logProfileUpdate = async (userId: string, changedFields: string[]): Promise<void> => {
  await logSecurityEvent({
    event_type: "profile_update",
    user_id: userId,
    details: {
      changed_fields: changedFields,
      timestamp: nowUTC(),
    },
    severity: "low",
  });
};

export const logAdminAction = async (
  userId: string,
  action: string,
  targetUserId?: string,
): Promise<void> => {
  await logSecurityEvent({
    event_type: "admin_action",
    user_id: userId,
    details: {
      action,
      target_user_id: targetUserId,
      timestamp: nowUTC(),
    },
    severity: "medium",
  });
};

import { useAuth } from "@/contexts/AuthContext";
import { AuditService } from "@/services/auditService";
import { AuditEventInput } from "@/types/audit";
import { useCallback, useMemo } from "react";

/**
 * Hook para registrar eventos de auditoría desde componentes.
 * Provee helpers tipados para CRUD automático.
 */
export function useAuditLog() {
  const { profile, user } = useAuth();

  const userContext = useMemo(
    () => ({
      user_id: profile?.id ? Number(profile.id) || 0 : 0,
      username: profile?.full_name || profile?.username || user?.email || "unknown",
      user_role: profile?.role || "unknown",
      session_id: user?.id || null,
    }),
    [profile, user],
  );

  /**
   * Log genérico
   */
  const log = useCallback(
    async (event: AuditEventInput) => {
      return AuditService.logEvent(event, userContext);
    },
    [userContext],
  );

  /**
   * Registrar CREATE
   */
  const logCreate = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: number | null,
      entityDescription?: string,
      additionalData?: any,
    ) => {
      return AuditService.logEvent(
        {
          action: "CREATE",
          module,
          entity_type: entityType,
          entity_id: entityId,
          entity_description: entityDescription,
          additional_data: additionalData,
        },
        userContext,
      );
    },
    [userContext],
  );

  /**
   * Registrar UPDATE con diff campo a campo
   */
  const logUpdate = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: number | null,
      oldData: Record<string, any>,
      newData: Record<string, any>,
      entityDescription?: string,
      ignoreFields: string[] = ["updated_at", "created_at"],
    ) => {
      const diffs = AuditService.computeDiff(oldData, newData, ignoreFields);
      if (diffs.length === 0) return Promise.resolve(null);

      return AuditService.logEvent(
        {
          action: "UPDATE",
          module,
          entity_type: entityType,
          entity_id: entityId,
          entity_description: entityDescription,
          change_reason: `${diffs.length} campo(s) modificado(s)`,
          additional_data: { changes: diffs },
        },
        userContext,
      );
    },
    [userContext],
  );

  /**
   * Registrar DELETE
   */
  const logDelete = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: number | null,
      entityDescription?: string,
    ) => {
      return AuditService.logEvent(
        {
          action: "DELETE",
          module,
          entity_type: entityType,
          entity_id: entityId,
          entity_description: entityDescription,
          severity: "CRITICAL",
        },
        userContext,
      );
    },
    [userContext],
  );

  /**
   * Registrar ASSIGN
   */
  const logAssign = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: number | null,
      assignee: string,
      entityDescription?: string,
    ) => {
      return AuditService.logEvent(
        {
          action: "ASSIGN",
          module,
          entity_type: entityType,
          entity_id: entityId,
          entity_description: entityDescription,
          change_reason: `Asignado a ${assignee}`,
          severity: "HIGH",
        },
        userContext,
      );
    },
    [userContext],
  );

  /**
   * Registrar EXPORT
   */
  const logExport = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      recordCount: number,
      format: string,
    ) => {
      const severity = recordCount > 100 ? "CRITICAL" : "HIGH";
      return AuditService.logEvent(
        {
          action: "EXPORT",
          module,
          entity_type: entityType,
          change_reason: `Exportación ${format} de ${recordCount} registros`,
          severity,
          additional_data: { format, count: recordCount },
        },
        userContext,
      );
    },
    [userContext],
  );

  return {
    log,
    logCreate,
    logUpdate,
    logDelete,
    logAssign,
    logExport,
    userContext,
  };
}

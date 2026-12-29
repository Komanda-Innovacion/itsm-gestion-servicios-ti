import { useAuth } from "@/contexts/AuthContext";
import { AuditService } from "@/services/auditService";
import { AuditEventInput } from "@/types/audit";
import { useCallback, useMemo } from "react";

type EntityId = string | number | null | undefined;

/**
 * Hook para registrar eventos de auditoría desde componentes.
 * Provee helpers tipados para CRUD automático.
 */
export function useAuditLog() {
  const { profile, user } = useAuth();

  const userContext = useMemo(
    () => ({
      user_id: 0,
      username: profile?.full_name || profile?.username || user?.email || "Sin nombre",
      user_role: profile?.role || "unknown",
      session_id: user?.id || null,
    }),
    [profile, user],
  );

  const log = useCallback(
    async (event: AuditEventInput) => {
      return AuditService.logEvent(event, userContext);
    },
    [userContext],
  );

  const logCreate = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: EntityId,
      entityDescription?: string,
      additionalData?: Record<string, unknown>,
    ) => {
      return AuditService.logEvent(
        {
          action: "CREATE",
          module,
          entity_type: entityType,
          entity_id: entityId ?? null,
          entity_description: entityDescription,
          additional_data: additionalData,
        },
        userContext,
      );
    },
    [userContext],
  );

  const logUpdate = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: EntityId,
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
          entity_id: entityId ?? null,
          entity_description: entityDescription,
          change_reason: `${diffs.length} campo(s) modificado(s)`,
          additional_data: { changes: diffs },
        },
        userContext,
      );
    },
    [userContext],
  );

  const logDelete = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: EntityId,
      entityDescription?: string,
    ) => {
      return AuditService.logEvent(
        {
          action: "DELETE",
          module,
          entity_type: entityType,
          entity_id: entityId ?? null,
          entity_description: entityDescription,
          severity: "CRITICAL",
        },
        userContext,
      );
    },
    [userContext],
  );

  const logAssign = useCallback(
    (
      module: AuditEventInput["module"],
      entityType: string,
      entityId: EntityId,
      assignee: string,
      entityDescription?: string,
    ) => {
      return AuditService.logEvent(
        {
          action: "ASSIGN",
          module,
          entity_type: entityType,
          entity_id: entityId ?? null,
          entity_description: entityDescription,
          change_reason: `Asignado a ${assignee}`,
          severity: "HIGH",
        },
        userContext,
      );
    },
    [userContext],
  );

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

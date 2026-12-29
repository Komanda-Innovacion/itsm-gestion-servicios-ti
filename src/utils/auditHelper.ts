/**
 * Helper de auditoría para uso directo en servicios sin hook.
 * La persona que ejecuta la acción la deriva el servidor a partir de la
 * sesión; aquí solo se aporta el identificador de sesión y metadatos.
 */
import { supabase } from "@/integrations/supabase/client";
import { AuditService } from "@/services/auditService";
import { AuditEventInput } from "@/types/audit";

let cachedProfile: { userId: string; full_name: string; role: string } | null = null;

function normalizarEntityId(entityId: number | string | null | undefined): string | null {
  if (entityId === null || entityId === undefined) return null;
  const value = String(entityId).trim();
  return value === "" ? null : value;
}

async function resolveUserContext() {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    if (cachedProfile && cachedProfile.userId === user.id) {
      return {
        user_id: 0,
        username: cachedProfile.full_name,
        user_role: cachedProfile.role,
        session_id: user.id,
      };
    }

    const { data } = await supabase
      .from("profiles")
      .select("id, full_name, username, role")
      .eq("id", user.id)
      .maybeSingle();

    if (data) {
      cachedProfile = {
        userId: user.id,
        full_name: data.full_name ?? data.username ?? user.email ?? "Sin nombre",
        role: data.role ?? "unknown",
      };
    }
    const context = cachedProfile ?? {
      userId: user.id,
      full_name: user.email ?? "Sin nombre",
      role: "unknown",
    };
    return {
      user_id: 0,
      username: context.full_name,
      user_role: context.role,
      session_id: user.id,
    };
  } catch {
    return null;
  }
}

export const auditLog = {
  async log(event: AuditEventInput) {
    const ctx = await resolveUserContext();
    return AuditService.logEvent(event, ctx ?? undefined);
  },

  /** Convierte un identificador de entidad (UUID, folio o numérico) a texto. */
  normalizarEntityId,

  async create(
    module: AuditEventInput["module"],
    entityType: string,
    entityId: number | string | null,
    description?: string,
    data?: Record<string, unknown>,
  ) {
    const id = normalizarEntityId(entityId);
    return this.log({
      action: "CREATE",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description ?? (id ? `Nuevo registro ${id}` : undefined),
      additional_data: data,
    });
  },

  async update(
    module: AuditEventInput["module"],
    entityType: string,
    entityId: number | string | null,
    oldData: Record<string, any>,
    newData: Record<string, any>,
    description?: string,
  ) {
    const id = normalizarEntityId(entityId);
    const diffs = AuditService.computeDiff(oldData, newData, ["updated_at", "created_at"]);
    if (diffs.length === 0) return null;
    return this.log({
      action: "UPDATE",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description,
      change_reason: `${diffs.length} campo(s) modificado(s)`,
      additional_data: { changes: diffs },
    });
  },

  async delete(
    module: AuditEventInput["module"],
    entityType: string,
    entityId: number | string | null,
    description?: string,
  ) {
    const id = normalizarEntityId(entityId);
    return this.log({
      action: "DELETE",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description,
      severity: "CRITICAL",
    });
  },

  async assign(
    module: AuditEventInput["module"],
    entityType: string,
    entityId: number | string | null,
    assignee: string,
    description?: string,
  ) {
    const id = normalizarEntityId(entityId);
    return this.log({
      action: "ASSIGN",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description,
      additional_data: { assignee },
      change_reason: `Asignado a ${assignee}`,
      severity: "HIGH",
    });
  },

  clearCache() {
    cachedProfile = null;
  },
};

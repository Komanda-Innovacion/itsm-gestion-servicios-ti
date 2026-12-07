/**
 * Helper de auditoría para uso directo en servicios sin hook.
 * Captura contexto de usuario desde Supabase Auth + profile cache.
 */
import { supabase } from "@/integrations/supabase/client";
import { AuditService } from "@/services/auditService";
import { AuditEventInput } from "@/types/audit";

let cachedProfile: { id: string; full_name: string; role: string } | null = null;

async function resolveUserContext() {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    if (cachedProfile) return cachedProfile;

    const { data } = await supabase
      .from("user_profiles")
      .select("id, full_name, role")
      .eq("id", user.id)
      .maybeSingle();

    if (data) {
      cachedProfile = {
        id: data.id,
        full_name: data.full_name ?? user.email ?? "unknown",
        role: data.role ?? "unknown",
      };
    }
    return (
      cachedProfile ?? {
        id: user.id,
        full_name: user.email ?? "unknown",
        role: "unknown",
      }
    );
  } catch {
    return null;
  }
}

export const auditLog = {
  async log(event: AuditEventInput) {
    const ctx = await resolveUserContext();
    return AuditService.logEvent(
      event,
      ctx
        ? {
            user_id: Number(ctx.id) || 0,
            username: ctx.full_name,
            user_role: ctx.role,
            session_id: ctx.id,
          }
        : undefined,
    );
  },

  /**
   * Normaliza el identificador de la entidad: la auditoría central usa id
   * numérico, pero módulos con UUID (transferencias de activos, gestión de
   * servicios) pasan strings; se guardan como referencia textual en
   * additional_data.entity_ref para no perder la trazabilidad.
   */
  normalizarEntityId(entityId: number | string | null | undefined): {
    id: number | null;
    ref?: string;
  } {
    if (entityId === null || entityId === undefined || entityId === "") {
      return { id: null };
    }
    const n = typeof entityId === "number" ? entityId : Number(entityId);
    if (Number.isFinite(n) && String(n) === String(entityId).trim()) {
      return { id: n };
    }
    return { id: null, ref: String(entityId) };
  },

  async create(
    module: AuditEventInput["module"],
    entityType: string,
    entityId: number | string | null,
    description?: string,
    data?: any,
  ) {
    const { id, ref } = this.normalizarEntityId(entityId);
    return this.log({
      action: "CREATE",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description ?? (ref ? `Entidad ${ref}` : undefined),
      additional_data: ref ? { ...data, entity_ref: ref } : data,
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
    const { id, ref } = this.normalizarEntityId(entityId);
    const diffs = AuditService.computeDiff(oldData, newData, ["updated_at", "created_at"]);
    if (diffs.length === 0) return null;
    return this.log({
      action: "UPDATE",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description ?? (ref ? `Entidad ${ref}` : undefined),
      change_reason: `${diffs.length} campo(s) modificado(s)`,
      additional_data: ref ? { changes: diffs, entity_ref: ref } : { changes: diffs },
    });
  },

  async delete(
    module: AuditEventInput["module"],
    entityType: string,
    entityId: number | string | null,
    description?: string,
  ) {
    const { id, ref } = this.normalizarEntityId(entityId);
    return this.log({
      action: "DELETE",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description ?? (ref ? `Entidad ${ref}` : undefined),
      additional_data: ref ? { entity_ref: ref } : undefined,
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
    const { id, ref } = this.normalizarEntityId(entityId);
    return this.log({
      action: "ASSIGN",
      module,
      entity_type: entityType,
      entity_id: id,
      entity_description: description ?? (ref ? `Entidad ${ref}` : undefined),
      additional_data: ref ? { assignee, entity_ref: ref } : undefined,
      change_reason: `Asignado a ${assignee}`,
      severity: "HIGH",
    });
  },

  clearCache() {
    cachedProfile = null;
  },
};

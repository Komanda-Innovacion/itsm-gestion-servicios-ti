/**
 * Servicio de Transferencia de Activos
 * Workflow: SOLICITADA → PENDIENTE_APROBACION → APROBADA → EN_TRANSITO → COMPLETADA
 * (con RECHAZADA / CANCELADA / ESCALADA como estados terminales o de alerta)
 */
import { supabase } from "@/integrations/supabase/client";
import { auditLog } from "@/utils/auditHelper";
import { notificationService } from "./notificationService";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
import {
  AssetTransfer,
  AssetTransferApproval,
  AssetTransferEvent,
  CreateTransferInput,
  TransferFilters,
  TransferListResult,
  TransferStatus,
  TransferWithRelations,
  requiredApprovalsForUrgency,
} from "@/types/transfers";

export class TransferError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const ASSET_JOIN = `
  asset:assets(id, serial_number, brand, model, description, business_unit_id, status, is_transferable)
`;

const NON_TRANSFERABLE_ASSET_STATUSES = ["BAJA", "INACTIVO", "INACTIVA", "Baja", "Inactivo"];
const ACTIVE_PENDING_STATUSES: TransferStatus[] = [
  "PENDIENTE_APROBACION",
  "ESCALADA",
  "SOLICITADA",
];
const TRANSFERABLE_STATES: TransferStatus[] = ["PENDIENTE_APROBACION", "ESCALADA", "SOLICITADA"];

type UserContext = {
  id: string;
  name: string;
  role: string;
};

async function getCurrentUserContext(): Promise<UserContext> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new TransferError("UNAUTHENTICATED", "Tu sesión no es válida. Inicia sesión nuevamente.");
  }
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, username, role")
    .eq("id", user.id)
    .maybeSingle();

  return {
    id: user.id,
    name: data?.full_name || data?.username || user.email || "Usuario",
    role: data?.role || "read_only",
  };
}

function assertAdmin(ctx: UserContext) {
  if (ctx.role !== "admin") {
    throw new TransferError("FORBIDDEN", "Solo un administrador puede realizar esta acción.");
  }
}

function assertCanExecute(ctx: UserContext) {
  if (ctx.role !== "admin" && ctx.role !== "tecnico") {
    throw new TransferError("FORBIDDEN", "No tienes permisos para ejecutar transferencias.");
  }
}

function sortEvents(events: AssetTransferEvent[]): AssetTransferEvent[] {
  return [...events].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

export const transferService = {
  /**
   * Crea una nueva solicitud de transferencia.
   * Valida activo, unidad destino, custodio y ausencia de transferencias pendientes.
   */
  async createTransfer(input: CreateTransferInput): Promise<AssetTransfer> {
    const ctx = await getCurrentUserContext();

    // 1. Validar activo
    const { data: asset, error: assetError } = await supabase
      .from("assets")
      .select("*, business_units(name), locations(name)")
      .eq("id", input.asset_id)
      .maybeSingle();

    if (assetError || !asset) {
      throw new TransferError("ASSET_NOT_FOUND", "El activo seleccionado no existe.");
    }

    const statusUpper = (asset.status || "").toUpperCase();
    if (NON_TRANSFERABLE_ASSET_STATUSES.includes(asset.status) || statusUpper.includes("BAJA")) {
      throw new TransferError(
        "ASSET_INACTIVE",
        "No se puede transferir un activo dado de baja o inactivo.",
      );
    }
    if (asset.is_transferable === false) {
      throw new TransferError(
        "ASSET_NOT_TRANSFERABLE",
        "Este activo no está marcado como transferible.",
      );
    }

    // 2. No transferencias pendientes del mismo activo
    const { data: pending, error: pendingError } = await supabase
      .from("asset_transfers")
      .select("id, transfer_number, status")
      .eq("asset_id", input.asset_id)
      .in("status", TRANSFERABLE_STATES);

    if (pendingError)
      throw new TransferError("DB_ERROR", "Error al validar transferencias previas.");
    if (pending && pending.length > 0) {
      throw new TransferError(
        "PENDING_TRANSFER",
        `El activo ya tiene una transferencia pendiente: ${pending[0].transfer_number}`,
      );
    }

    // 3. Validar unidad destino
    if (input.to_business_unit_id === asset.business_unit_id) {
      throw new TransferError(
        "SAME_UNIT",
        "El activo ya pertenece a la unidad de destino. Si es una reubicación interna, ajusta el tipo de transferencia.",
      );
    }
    const { data: toUnit, error: unitError } = await supabase
      .from("business_units")
      .select("id, name")
      .eq("id", input.to_business_unit_id)
      .maybeSingle();

    if (unitError || !toUnit) {
      throw new TransferError("UNIT_NOT_FOUND", "La unidad de negocio destino no existe.");
    }

    // 4. Validar custodio destino
    let toCustodianName: string | null = null;
    if (input.to_custodian_id) {
      const { data: custodian } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .eq("id", input.to_custodian_id)
        .maybeSingle();

      if (!custodian) {
        throw new TransferError(
          "CUSTODIAN_NOT_FOUND",
          "El custodio destino seleccionado no existe.",
        );
      }
      toCustodianName = custodian.full_name || custodian.username || "Custodio";
    }

    const requiredApprovals = requiredApprovalsForUrgency(input.urgency_level);

    const fromUnitName = asset.business_units?.name || "Unidad desconocida";

    // 5. Insertar transferencia
    const { data: created, error: insertError } = await supabase
      .from("asset_transfers")
      .insert({
        asset_id: input.asset_id,
        asset_description:
          asset.description || `${asset.brand} ${asset.model} ${asset.serial_number}`.trim(),
        from_business_unit_id: asset.business_unit_id,
        from_business_unit_name: fromUnitName,
        from_location: asset.locations?.name ?? null,
        from_custodian_id: null,
        from_custodian_name: null,
        to_business_unit_id: toUnit.id,
        to_business_unit_name: toUnit.name,
        to_location: input.to_location,
        to_custodian_id: input.to_custodian_id ?? null,
        to_custodian_name: toCustodianName,
        transfer_type: input.transfer_type,
        reason: input.reason,
        urgency_level: input.urgency_level,
        status: "PENDIENTE_APROBACION",
        required_approvals: requiredApprovals,
        approvals_count: 0,
        requested_by: ctx.id,
        requested_by_name: ctx.name,
        expected_return_date: input.expected_return_date || null,
        evidence_files: input.evidence_files ?? [],
        additional_notes: input.additional_notes || null,
        related_purchase_id: input.related_purchase_id ?? null,
        related_ticket_id: input.related_ticket_id ?? null,
      })
      .select("*")
      .single();

    if (insertError || !created) {
      throw new TransferError("DB_ERROR", "No se pudo registrar la transferencia.");
    }

    // 6. Timeline
    await this.addEvent(created.id, "SOLICITADA", ctx, null);

    // 7. Auditoría
    await auditLog.log({
      action: "TRANSFER_REQUESTED",
      module: "inventory",
      entity_type: "asset_transfer",
      entity_description: created.transfer_number,
      change_reason: `Transferencia ${created.transfer_number} solicitada por ${ctx.name}`,
      additional_data: { transfer: created, request: input },
    });

    // 8. Notificaciones a admins
    await notificationService.notifyTransferRequested(created, ctx.name);

    return created as AssetTransfer;
  },

  /**
   * Sube un archivo de evidencia al bucket transfer-evidence.
   */
  async uploadEvidence(
    transferId: string,
    file: File,
  ): Promise<{
    file_path: string;
    file_name: string;
    file_type: string;
    file_size: number;
    uploaded_at: string;
  }> {
    const sanitized = file.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `transfers/${transferId}/${Date.now()}-${sanitized}`;

    const { error } = await supabase.storage
      .from("transfer-evidence")
      .upload(filePath, file, { upsert: false });

    if (error) {
      throw new TransferError("UPLOAD_ERROR", "No se pudo subir el archivo de evidencia.");
    }

    return {
      file_path: filePath,
      file_name: file.name,
      file_type: file.type || "application/octet-stream",
      file_size: file.size,
      uploaded_at: new Date().toISOString(),
    };
  },

  /**
   * Adjunta metadatos de evidencia a la transferencia.
   */
  async attachEvidence(
    transferId: string,
    files: Array<{
      file_path: string;
      file_name: string;
      file_type: string;
      file_size: number;
      uploaded_at?: string;
    }>,
  ): Promise<AssetTransfer> {
    const transfer = await this.getById(transferId);
    const merged = [...(transfer.evidence_files ?? []), ...files];

    const { data, error } = await supabase
      .from("asset_transfers")
      .update({ evidence_files: merged })
      .eq("id", transferId)
      .select("*")
      .single();

    if (error || !data)
      throw new TransferError("DB_ERROR", "No se pudieron adjuntar los archivos.");
    return data as AssetTransfer;
  },

  async getById(transferId: string): Promise<TransferWithRelations> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select(`
        *,
        asset:assets(id, serial_number, brand, model, description, business_unit_id, status, is_transferable),
        approvals:asset_transfer_approvals(*),
        events:asset_transfer_events(*)
      `)
      .eq("id", transferId)
      .maybeSingle();

    if (error || !data) {
      throw new TransferError("NOT_FOUND", "La transferencia no existe.");
    }

    return {
      ...data,
      approvals: (data.approvals ?? []) as AssetTransferApproval[],
      events: sortEvents((data.events ?? []) as AssetTransferEvent[]),
    } as TransferWithRelations;
  },

  async addEvent(
    transferId: string,
    eventType: AssetTransferEvent["event_type"],
    ctx: UserContext | null,
    comments: string | null,
    metadata?: Record<string, any>,
  ): Promise<void> {
    await supabase.from("asset_transfer_events").insert({
      transfer_id: transferId,
      event_type: eventType,
      user_id: ctx?.id ?? null,
      user_name: ctx?.name ?? null,
      comments,
      metadata: metadata ?? null,
    });
  },

  /**
   * Aprobar transferencia. Cualquier admin puede cubrir los roles requeridos.
   */
  async approveTransfer(transferId: string, comments: string): Promise<AssetTransfer> {
    const ctx = await getCurrentUserContext();
    assertAdmin(ctx);

    const transfer = await this.getById(transferId);

    if (!ACTIVE_PENDING_STATUSES.includes(transfer.status)) {
      throw new TransferError("INVALID_STATE", "La transferencia no está pendiente de aprobación.");
    }

    const alreadyApproved = transfer.approvals?.some(
      (a) => a.approver_id === ctx.id && a.decision === "APROBADA",
    );
    if (alreadyApproved) {
      throw new TransferError("ALREADY_APPROVED", "Ya aprobaste esta transferencia.");
    }

    const { error: approvalError } = await supabase.from("asset_transfer_approvals").insert({
      transfer_id: transferId,
      approver_id: ctx.id,
      approver_name: ctx.name,
      approval_role: "SUPER_ADMIN",
      decision: "APROBADA",
      comments: comments || null,
    });
    if (approvalError) throw new TransferError("DB_ERROR", "No se pudo registrar la aprobación.");

    const newCount = (transfer.approvals_count ?? 0) + 1;
    const isFullyApproved = newCount >= transfer.required_approvals;
    const nextStatus: TransferStatus = isFullyApproved ? "APROBADA" : "PENDIENTE_APROBACION";

    const { data: updated, error: updateError } = await supabase
      .from("asset_transfers")
      .update({
        status: nextStatus,
        approvals_count: newCount,
        approved_by: ctx.id,
        approved_by_name: ctx.name,
        approval_date: new Date().toISOString(),
        approval_comments: comments || null,
      })
      .eq("id", transferId)
      .select("*")
      .single();

    if (updateError || !updated) {
      throw new TransferError("DB_ERROR", "No se pudo actualizar la transferencia.");
    }

    await this.addEvent(transferId, "APROBADA", ctx, comments || `Aprobada por ${ctx.name}`, {
      approvals_count: newCount,
      required: transfer.required_approvals,
    });

    await auditLog.log({
      action: "TRANSFER_APPROVED",
      module: "inventory",
      entity_type: "asset_transfer",
      entity_description: updated.transfer_number,
      change_reason: `Aprobación ${newCount}/${transfer.required_approvals}`,
      additional_data: { transfer: updated, approver: ctx.name, comments },
    });

    await notificationService.notifyTransferApproved(updated, ctx.name, isFullyApproved);

    return updated as AssetTransfer;
  },

  async rejectTransfer(transferId: string, reason: string): Promise<AssetTransfer> {
    const ctx = await getCurrentUserContext();
    assertAdmin(ctx);

    const transfer = await this.getById(transferId);
    if (!ACTIVE_PENDING_STATUSES.includes(transfer.status)) {
      throw new TransferError("INVALID_STATE", "La transferencia no está pendiente de aprobación.");
    }

    const { error: approvalError } = await supabase.from("asset_transfer_approvals").insert({
      transfer_id: transferId,
      approver_id: ctx.id,
      approver_name: ctx.name,
      approval_role: "SUPER_ADMIN",
      decision: "RECHAZADA",
      comments: reason || null,
    });
    if (approvalError) throw new TransferError("DB_ERROR", "No se pudo registrar el rechazo.");

    const { data: updated, error: updateError } = await supabase
      .from("asset_transfers")
      .update({
        status: "RECHAZADA",
        approved_by: ctx.id,
        approved_by_name: ctx.name,
        approval_date: new Date().toISOString(),
        approval_comments: reason,
      })
      .eq("id", transferId)
      .select("*")
      .single();

    if (updateError || !updated)
      throw new TransferError("DB_ERROR", "No se pudo rechazar la transferencia.");

    await this.addEvent(transferId, "RECHAZADA", ctx, reason);
    await auditLog.log({
      action: "TRANSFER_REJECTED",
      module: "inventory",
      entity_type: "asset_transfer",
      entity_description: updated.transfer_number,
      change_reason: `Rechazada por ${ctx.name}: ${reason}`,
      additional_data: { transfer: updated, approver: ctx.name, reason },
    });
    await notificationService.notifyTransferRejected(updated, ctx.name, reason);

    return updated as AssetTransfer;
  },

  /**
   * Ejecutar el movimiento físico: marca EN_TRANSITO y actualiza la unidad/locación del activo.
   */
  async executeTransfer(
    transferId: string,
    evidence?: CreateTransferInput["evidence_files"],
  ): Promise<AssetTransfer> {
    const ctx = await getCurrentUserContext();
    assertCanExecute(ctx);

    const transfer = await this.getById(transferId);
    if (transfer.status !== "APROBADA") {
      throw new TransferError(
        "INVALID_STATE",
        "La transferencia debe estar aprobada antes de ejecutarse.",
      );
    }

    // Resolver locación destino (get-or-create)
    let locationId: string | null = null;
    if (transfer.to_location?.trim()) {
      const { data: existing } = await supabase
        .from("locations")
        .select("id")
        .eq("name", transfer.to_location.trim())
        .maybeSingle();

      if (existing) {
        locationId = existing.id;
      } else {
        const { data: created, error: locError } = await supabase
          .from("locations")
          .insert({ name: transfer.to_location.trim() })
          .select("id")
          .single();
        if (!locError && created) locationId = created.id;
      }
    }

    const { error: assetError } = await supabase
      .from("assets")
      .update({
        business_unit_id: transfer.to_business_unit_id,
        location_id: locationId,
      })
      .eq("id", transfer.asset_id);

    if (assetError) throw new TransferError("DB_ERROR", "No se pudo actualizar el activo.");

    const { data: updated, error: updateError } = await supabase
      .from("asset_transfers")
      .update({
        status: "EN_TRANSITO",
        executed_by: ctx.id,
        effective_date: new Date().toISOString(),
        evidence_files: evidence ?? transfer.evidence_files ?? [],
      })
      .eq("id", transferId)
      .select("*")
      .single();

    if (updateError || !updated)
      throw new TransferError("DB_ERROR", "No se pudo marcar como en tránsito.");

    await this.addEvent(transferId, "EN_TRANSITO", ctx, "Movimiento físico iniciado");
    await auditLog.log({
      action: "TRANSFER_EXECUTED",
      module: "inventory",
      entity_type: "asset_transfer",
      entity_description: updated.transfer_number,
      change_reason: `Ejecutada por ${ctx.name}: ${updated.from_business_unit_name} → ${updated.to_business_unit_name}`,
      additional_data: { transfer: updated, executor: ctx.name },
    });
    await notificationService.notifyTransferExecuted(updated, ctx.name);

    return updated as AssetTransfer;
  },

  /**
   * Confirmar recepción del activo → COMPLETADA.
   */
  async confirmReception(
    transferId: string,
    signature: string,
    custodianId?: string,
  ): Promise<AssetTransfer> {
    const ctx = await getCurrentUserContext();

    const transfer = await this.getById(transferId);
    if (transfer.status !== "EN_TRANSITO" && transfer.status !== "APROBADA") {
      throw new TransferError("INVALID_STATE", "La transferencia no está en tránsito.");
    }

    let custodianName: string | null = transfer.to_custodian_name;
    if (custodianId && custodianId !== transfer.to_custodian_id) {
      const { data: custodian } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .eq("id", custodianId)
        .maybeSingle();
      if (!custodian) throw new TransferError("CUSTODIAN_NOT_FOUND", "El custodio no existe.");
      custodianName = custodian.full_name || custodian.username || "Custodio";
    }

    const { data: updated, error: updateError } = await supabase
      .from("asset_transfers")
      .update({
        status: "COMPLETADA",
        completed_by: ctx.id,
        completed_date: new Date().toISOString(),
        to_custodian_id: custodianId ?? transfer.to_custodian_id ?? ctx.id,
        to_custodian_name: custodianName ?? ctx.name,
        approval_comments: transfer.approval_comments
          ? `${transfer.approval_comments}\n\nFirma de recepción: ${signature}`
          : `Firma de recepción: ${signature}`,
      })
      .eq("id", transferId)
      .select("*")
      .single();

    if (updateError || !updated)
      throw new TransferError("DB_ERROR", "No se pudo confirmar la recepción.");

    await this.addEvent(transferId, "COMPLETADA", ctx, `Recepción confirmada por ${ctx.name}`);
    await auditLog.log({
      action: "TRANSFER_COMPLETED",
      module: "inventory",
      entity_type: "asset_transfer",
      entity_description: updated.transfer_number,
      change_reason: `Completada por ${ctx.name}`,
      additional_data: { transfer: updated, receiver: ctx.name, signature },
    });
    await notificationService.notifyTransferCompleted(updated, ctx.name);

    return updated as AssetTransfer;
  },

  async cancelTransfer(transferId: string, reason: string): Promise<AssetTransfer> {
    const ctx = await getCurrentUserContext();

    const transfer = await this.getById(transferId);
    if (
      transfer.status === "COMPLETADA" ||
      transfer.status === "CANCELADA" ||
      transfer.status === "RECHAZADA"
    ) {
      throw new TransferError("INVALID_STATE", "Esta transferencia ya no puede cancelarse.");
    }

    const { data: updated, error: updateError } = await supabase
      .from("asset_transfers")
      .update({
        status: "CANCELADA",
        canceled_by: ctx.id,
        cancel_reason: reason,
      })
      .eq("id", transferId)
      .select("*")
      .single();

    if (updateError || !updated)
      throw new TransferError("DB_ERROR", "No se pudo cancelar la transferencia.");

    await this.addEvent(transferId, "CANCELADA", ctx, reason);
    await auditLog.log({
      action: "TRANSFER_CANCELLED",
      module: "inventory",
      entity_type: "asset_transfer",
      entity_description: updated.transfer_number,
      change_reason: `Cancelada por ${ctx.name}: ${reason}`,
      additional_data: { transfer: updated, user: ctx.name, reason },
    });
    await notificationService.notifyTransferCancelled(updated, ctx.name, reason);

    return updated as AssetTransfer;
  },

  /**
   * Historial con filtros y paginación (50 por página).
   */
  async getTransferHistory(
    filters: TransferFilters = {},
    page = 1,
    pageSize = 50,
  ): Promise<TransferListResult> {
    let query = supabase.from("asset_transfers").select(`*, ${ASSET_JOIN}`, { count: "exact" });

    if (filters.status) query = query.eq("status", filters.status);
    if (filters.transfer_type) query = query.eq("transfer_type", filters.transfer_type);
    if (filters.urgency_level) query = query.eq("urgency_level", filters.urgency_level);
    if (filters.from_business_unit_id)
      query = query.eq("from_business_unit_id", filters.from_business_unit_id);
    if (filters.to_business_unit_id)
      query = query.eq("to_business_unit_id", filters.to_business_unit_id);
    if (filters.start_date) query = query.gte("request_date", filters.start_date);
    if (filters.end_date) query = query.lte("request_date", filters.end_date);
    if (filters.search && filters.search.trim()) {
      const term = filters.search.trim();
      query = query.or(`transfer_number.ilike.%${term}%,asset_description.ilike.%${term}%`);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.order("request_date", { ascending: false }).range(from, to);

    const { data, error, count } = await query;
    if (error) {
      throw new TransferError("DB_ERROR", "Error al consultar el historial.");
    }
    return { data: (data ?? []) as TransferWithRelations[], count: count ?? 0 };
  },

  async getAssetTransferHistory(assetId: string): Promise<TransferWithRelations[]> {
    const { data, error } = await supabase
      .from("asset_transfers")
      .select(
        `*, ${ASSET_JOIN}, approvals:asset_transfer_approvals(*), events:asset_transfer_events(*)`,
      )
      .eq("asset_id", assetId)
      .order("request_date", { ascending: false });

    if (error) throw new TransferError("DB_ERROR", "Error al consultar el historial del activo.");
    return (data ?? []) as TransferWithRelations[];
  },

  /**
   * Transferencias pendientes priorizadas por urgencia (CRÍTICA primero) con tiempo transcurrido.
   * El orden por urgencia se resuelve en memoria, por lo que la paginación se aplica
   * después de ordenar el subconjunto de pendientes.
   */
  async getPendingApprovals(
    pagination: PaginationParams = {},
  ): Promise<
    PaginatedResult<AssetTransfer & { elapsed_hours: number; is_escalated: boolean }>
  > {
    const { page, pageSize } = normalizePagination(pagination);

    await this.detectEscalations();

    const { data, error } = await supabase
      .from("asset_transfers")
      .select(`*, ${ASSET_JOIN}`)
      .in("status", ["PENDIENTE_APROBACION", "ESCALADA"])
      .order("request_date", { ascending: true });

    if (error) throw new TransferError("DB_ERROR", "Error al consultar pendientes.");

    const now = Date.now();
    const items = (data ?? []).map((t) => ({
      ...(t as AssetTransfer),
      elapsed_hours: Math.max(0, Math.floor((now - new Date(t.request_date).getTime()) / 3600000)),
      is_escalated: t.status === "ESCALADA",
    }));

    const order: Record<string, number> = { ESCALADA: 0, CRITICA: 1, ALTA: 2, NORMAL: 3 };
    const sorted = items.sort((a, b) => {
      const aKey = a.is_escalated ? "ESCALADA" : a.urgency_level;
      const bKey = b.is_escalated ? "ESCALADA" : b.urgency_level;
      return order[aKey] - order[bKey] || b.elapsed_hours - a.elapsed_hours;
    });

    const from = (page - 1) * pageSize;
    return buildPaginatedResult(sorted.slice(from, from + pageSize), sorted.length, page, pageSize);
  },

  /**
   * Marca como ESCALADA las críticas con más de 24h sin aprobación.
   */
  async detectEscalations(): Promise<number> {
    const cutoff = new Date(Date.now() - 24 * 3600000).toISOString();

    const { data, error } = await supabase
      .from("asset_transfers")
      .select("id, transfer_number")
      .in("status", ["PENDIENTE_APROBACION", "SOLICITADA"])
      .eq("urgency_level", "CRITICA")
      .lt("request_date", cutoff);

    if (error) return 0;

    if (data && data.length > 0) {
      const ids = data.map((t) => t.id);
      await supabase.from("asset_transfers").update({ status: "ESCALADA" }).in("id", ids);
      await supabase.from("asset_transfer_events").insert(
        data.map((t) => ({
          transfer_id: t.id,
          event_type: "ESCALADA" as const,
          comments: "Escalada automáticamente: más de 24h sin aprobación.",
        })),
      );
    }
    return data?.length ?? 0;
  },

  /**
   * Búsqueda de activos transferibles (Activo + is_transferable) para el selector.
   */
  async searchTransferableAssets(search?: string, limit = 50) {
    let query = supabase
      .from("assets")
      .select(`
        id, serial_number, brand, model, description, business_unit_id, status, is_transferable,
        business_units(name), locations(name)
      `)
      .eq("status", "Activo")
      .eq("is_transferable", true)
      .order("brand")
      .limit(limit);

    if (search && search.trim()) {
      const term = search.trim();
      query = query.or(
        `serial_number.ilike.%${term}%,description.ilike.%${term}%,brand.ilike.%${term}%,model.ilike.%${term}%`,
      );
    }

    const { data, error } = await query;
    if (error) throw new TransferError("DB_ERROR", "Error al buscar activos.");
    return data ?? [];
  },

  /**
   * Exporta el historial a CSV.
   */
  async exportCsv(filters: TransferFilters = {}): Promise<string> {
    const { data } = await this.getTransferHistory(filters, 1, 10000);

    const headers = [
      "Transferencia",
      "Activo",
      "Origen",
      "Destino",
      "Tipo",
      "Urgencia",
      "Estado",
      "Solicitante",
      "Fecha Solicitud",
      "Aprobaciones",
      "Motivo",
    ];
    const typeLabels: Record<string, string> = {
      URGENCIA_OPERATIVA: "Urgencia Operativa",
      REUBICACION_PLANEADA: "Reubicación Planeada",
      BAJA_Y_REMPLAZO: "Baja y Reemplazo",
      PRESTAMO_TEMPORAL: "Préstamo Temporal",
      REESTRUCTURACION: "Reestructuración",
      OTRO: "Otro",
    };
    const statusLabels: Record<string, string> = {
      SOLICITADA: "Solicitada",
      PENDIENTE_APROBACION: "Pendiente de Aprobación",
      APROBADA: "Aprobada",
      RECHAZADA: "Rechazada",
      EN_TRANSITO: "En Tránsito",
      COMPLETADA: "Completada",
      CANCELADA: "Cancelada",
      ESCALADA: "Escalada",
    };

    const csv = [
      headers.join(","),
      ...data.map((t) =>
        [
          t.transfer_number,
          t.asset_description,
          t.from_business_unit_name,
          t.to_business_unit_name,
          typeLabels[t.transfer_type] ?? t.transfer_type,
          t.urgency_level,
          statusLabels[t.status] ?? t.status,
          t.requested_by_name,
          new Date(t.request_date).toLocaleString("es-MX"),
          `${t.approvals_count}/${t.required_approvals}`,
          t.reason,
        ]
          .map((v) => {
            const s = String(v ?? "").replace(/"/g, '""');
            return `"${s}"`;
          })
          .join(","),
      ),
    ].join("\n");

    return csv;
  },
};

/**
 * Tipos para el módulo de Transferencia de Activos
 */

export type TransferType =
  | "URGENCIA_OPERATIVA"
  | "REUBICACION_PLANEADA"
  | "BAJA_Y_REMPLAZO"
  | "PRESTAMO_TEMPORAL"
  | "REESTRUCTURACION"
  | "OTRO";

export type TransferStatus =
  | "SOLICITADA"
  | "PENDIENTE_APROBACION"
  | "APROBADA"
  | "RECHAZADA"
  | "EN_TRANSITO"
  | "COMPLETADA"
  | "CANCELADA"
  | "ESCALADA";

export type UrgencyLevel = "NORMAL" | "ALTA" | "CRITICA";

export type ApprovalRole = "ORIGEN" | "DESTINO" | "SUPER_ADMIN";

export type ApprovalDecision = "APROBADA" | "RECHAZADA";

export interface TransferEvidenceFile {
  id?: string;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_at?: string;
}

export interface AssetTransfer {
  id: string;
  transfer_number: string;
  asset_id: string;
  asset_description: string;
  from_business_unit_id: string | null;
  from_business_unit_name: string;
  from_location: string | null;
  from_custodian_id: string | null;
  from_custodian_name: string | null;
  to_business_unit_id: string;
  to_business_unit_name: string;
  to_location: string;
  to_custodian_id: string | null;
  to_custodian_name: string | null;
  transfer_type: TransferType;
  reason: string;
  urgency_level: UrgencyLevel;
  request_date: string;
  effective_date: string | null;
  expected_return_date: string | null;
  status: TransferStatus;
  required_approvals: number;
  approvals_count: number;
  requested_by: string;
  requested_by_name: string;
  approved_by: string | null;
  approved_by_name: string | null;
  approval_date: string | null;
  approval_comments: string | null;
  executed_by: string | null;
  completed_by: string | null;
  completed_date: string | null;
  canceled_by: string | null;
  cancel_reason: string | null;
  related_ticket_id: string | null;
  related_purchase_id: string | null;
  evidence_files: TransferEvidenceFile[] | null;
  additional_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssetTransferApproval {
  id: string;
  transfer_id: string;
  approver_id: string;
  approver_name: string;
  approval_role: ApprovalRole;
  decision: ApprovalDecision;
  comments: string | null;
  decided_at: string;
}

export interface AssetTransferEvent {
  id: string;
  transfer_id: string;
  event_type:
    | "SOLICITADA"
    | "APROBADA"
    | "RECHAZADA"
    | "ESCALADA"
    | "EN_TRANSITO"
    | "COMPLETADA"
    | "CANCELADA"
    | "COMENTARIO";
  user_id: string | null;
  user_name: string | null;
  comments: string | null;
  metadata: Record<string, any> | null;
  created_at: string;
}

export interface TransferWithRelations extends AssetTransfer {
  asset?: {
    id: string;
    serial_number: string;
    brand: string;
    model: string;
    description: string;
    business_unit_id: string;
    status: string;
    is_transferable: boolean | null;
  } | null;
  approvals?: AssetTransferApproval[];
  events?: AssetTransferEvent[];
}

export interface TransferFilters {
  search?: string;
  status?: TransferStatus | "";
  transfer_type?: TransferType | "";
  urgency_level?: UrgencyLevel | "";
  from_business_unit_id?: string;
  to_business_unit_id?: string;
  start_date?: string;
  end_date?: string;
}

export interface TransferListResult {
  data: TransferWithRelations[];
  count: number;
}

export interface CreateTransferInput {
  asset_id: string;
  to_business_unit_id: string;
  to_location: string;
  to_custodian_id?: string | null;
  transfer_type: TransferType;
  reason: string;
  urgency_level: UrgencyLevel;
  expected_return_date?: string | null;
  evidence_files?: TransferEvidenceFile[];
  additional_notes?: string | null;
  related_ticket_id?: string | null;
}

export interface PendingApprovalItem extends AssetTransfer {
  elapsed_hours: number;
  is_escalated: boolean;
}

export const TRANSFER_TYPE_LABELS: Record<TransferType, string> = {
  URGENCIA_OPERATIVA: "Urgencia Operativa",
  REUBICACION_PLANEADA: "Reubicación Planeada",
  BAJA_Y_REMPLAZO: "Baja y Reemplazo",
  PRESTAMO_TEMPORAL: "Préstamo Temporal",
  REESTRUCTURACION: "Reestructuración",
  OTRO: "Otro",
};

export const URGENCY_LABELS: Record<UrgencyLevel, string> = {
  NORMAL: "Normal",
  ALTA: "Alta",
  CRITICA: "Crítica",
};

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  SOLICITADA: "Solicitada",
  PENDIENTE_APROBACION: "Pendiente de Aprobación",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  EN_TRANSITO: "En Tránsito",
  COMPLETADA: "Completada",
  CANCELADA: "Cancelada",
  ESCALADA: "Escalada",
};

export function requiredApprovalsForUrgency(urgency: UrgencyLevel): number {
  switch (urgency) {
    case "CRITICA":
      return 3;
    case "ALTA":
      return 2;
    default:
      return 1;
  }
}

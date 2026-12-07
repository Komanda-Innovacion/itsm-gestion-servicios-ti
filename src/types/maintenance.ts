export type MaintenanceStatus = "pendiente" | "en_progreso" | "completado" | "cancelado";
export type ChecklistItemStatus = "completado" | "no_aplica" | "pendiente" | "con_observaciones";

export interface MaintenanceChecklist {
  id: string;
  name: string;
  description: string | null;
  equipment_type_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceChecklistItem {
  id: string;
  checklist_id: string;
  category: string;
  title: string;
  description: string | null;
  position: number;
  is_required: boolean;
  created_at: string;
}

export interface MaintenanceSchedule {
  id: string;
  checklist_id: string;
  business_unit_id: string;
  asset_id: string | null;
  scheduled_date: string;
  assigned_to: string | null;
  status: MaintenanceStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  started_at: string | null;
  // Joined data
  checklist?: MaintenanceChecklist;
  business_unit?: { id: string; name: string };
  asset?: { id: string; description: string; serial_number: string; brand: string; model: string };
  assigned_profile?: { id: string; full_name: string | null };
  created_by_profile?: { id: string; full_name: string | null };
}

export interface MaintenanceDraft {
  id: string;
  schedule_id: string;
  user_id: string;
  item_states: Record<string, { status: ChecklistItemStatus; comment: string }>;
  general_notes: string | null;
  elapsed_seconds: number;
  last_saved_at: string;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceRecord {
  id: string;
  schedule_id: string | null;
  asset_id: string | null;
  checklist_id: string;
  business_unit_id: string;
  performed_by: string | null;
  performed_date: string;
  duration_minutes: number | null;
  general_notes: string | null;
  photos: string[];
  created_at: string;
  // Joined data
  checklist?: MaintenanceChecklist;
  business_unit?: { id: string; name: string };
  asset?: { id: string; description: string; serial_number: string };
  performed_by_profile?: { id: string; full_name: string | null };
  items?: MaintenanceRecordItem[];
}

export interface MaintenanceRecordItem {
  id: string;
  record_id: string;
  checklist_item_id: string;
  status: ChecklistItemStatus;
  comment: string | null;
  created_at: string;
  // Joined data
  checklist_item?: MaintenanceChecklistItem;
}

export interface MaintenanceRecordItemInput {
  checklist_item_id: string;
  status: ChecklistItemStatus;
  comment: string | null;
}

export interface CreateMaintenanceRecordInput {
  schedule_id?: string | null;
  asset_id?: string | null;
  checklist_id: string;
  business_unit_id: string;
  performed_by: string;
  duration_minutes?: number;
  general_notes?: string;
  photos?: string[];
  items: MaintenanceRecordItemInput[];
}

export interface CreateMaintenanceScheduleInput {
  checklist_id: string;
  business_unit_id: string;
  asset_id?: string | null;
  scheduled_date: string;
  assigned_to?: string | null;
  notes?: string;
  created_by: string;
}

export interface SaveMaintenanceDraftInput {
  schedule_id: string;
  user_id: string;
  item_states: Record<string, { status: ChecklistItemStatus; comment: string }>;
  general_notes: string;
  elapsed_seconds: number;
}

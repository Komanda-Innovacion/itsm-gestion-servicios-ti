import { supabase } from "@/integrations/supabase/client";
import type {
  MaintenanceChecklist,
  MaintenanceChecklistItem,
  MaintenanceDraft,
  MaintenanceRecord,
  MaintenanceSchedule,
  MaintenanceStatus,
  CreateMaintenanceScheduleInput,
  CreateMaintenanceRecordInput,
  SaveMaintenanceDraftInput,
} from "@/types/maintenance";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

// Checklists
export const fetchChecklists = async (): Promise<MaintenanceChecklist[]> => {
  const { data, error } = await supabase
    .from("maintenance_checklists")
    .select("*")
    .eq("is_active", true)
    .order("name");

  if (error) throw error;
  return data || [];
};

export const fetchChecklistById = async (id: string): Promise<MaintenanceChecklist | null> => {
  const { data, error } = await supabase
    .from("maintenance_checklists")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data;
};

export const fetchChecklistItems = async (
  checklistId: string,
): Promise<MaintenanceChecklistItem[]> => {
  const { data, error } = await supabase
    .from("maintenance_checklist_items")
    .select("*")
    .eq("checklist_id", checklistId)
    .order("position");

  if (error) throw error;
  return data || [];
};

// Schedules
export const fetchSchedules = async (filters?: {
  businessUnitId?: string;
  status?: MaintenanceStatus;
  fromDate?: string;
  toDate?: string;
}): Promise<MaintenanceSchedule[]> => {
  let query = supabase
    .from("maintenance_schedules")
    .select(`
      *,
      checklist:maintenance_checklists(*),
      business_unit:business_units(id, name),
      asset:assets(id, description, serial_number, brand, model),
      assigned_profile:profiles!maintenance_schedules_assigned_to_fkey(id, full_name),
      created_by_profile:profiles!maintenance_schedules_created_by_fkey(id, full_name)
    `)
    .order("scheduled_date", { ascending: false });

  if (filters?.businessUnitId) {
    query = query.eq("business_unit_id", filters.businessUnitId);
  }
  if (filters?.status) {
    query = query.eq("status", filters.status);
  }
  if (filters?.fromDate) {
    query = query.gte("scheduled_date", filters.fromDate);
  }
  if (filters?.toDate) {
    query = query.lte("scheduled_date", filters.toDate);
  }

  const { data, error } = await query;

  if (error) throw error;
  return (data || []) as MaintenanceSchedule[];
};

export const fetchScheduleById = async (id: string): Promise<MaintenanceSchedule | null> => {
  const { data, error } = await supabase
    .from("maintenance_schedules")
    .select(`
      *,
      checklist:maintenance_checklists(*),
      business_unit:business_units(id, name),
      asset:assets(id, description, serial_number, brand, model),
      assigned_profile:profiles!maintenance_schedules_assigned_to_fkey(id, full_name),
      created_by_profile:profiles!maintenance_schedules_created_by_fkey(id, full_name)
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  return data as MaintenanceSchedule | null;
};

export const createSchedule = async (
  input: CreateMaintenanceScheduleInput,
): Promise<MaintenanceSchedule> => {
  const { data, error } = await supabase
    .from("maintenance_schedules")
    .insert({
      checklist_id: input.checklist_id,
      business_unit_id: input.business_unit_id,
      asset_id: input.asset_id || null,
      scheduled_date: input.scheduled_date,
      assigned_to: input.assigned_to || null,
      notes: input.notes || null,
      created_by: input.created_by,
      status: "pendiente",
    })
    .select()
    .single();

  if (error) throw error;
  return data as MaintenanceSchedule;
};

export const updateScheduleStatus = async (
  id: string,
  status: MaintenanceStatus,
): Promise<void> => {
  // Al llegar a un estado terminal se resetea started_at para que una nueva
  // ejecución del schedule inicie el contador desde cero.
  const updates: Partial<Record<"status" | "started_at", unknown>> = { status };
  if (status === "completado" || status === "cancelado") {
    updates.started_at = null;
  }

  const { error } = await supabase.from("maintenance_schedules").update(updates).eq("id", id);

  if (error) throw error;
};

export const deleteSchedule = async (id: string): Promise<void> => {
  const { error } = await supabase.from("maintenance_schedules").delete().eq("id", id);

  if (error) throw error;
};

// Records
export const fetchRecords = async (filters?: {
  businessUnitId?: string;
  fromDate?: string;
  toDate?: string;
}): Promise<MaintenanceRecord[]> => {
  let query = supabase
    .from("maintenance_records")
    .select(`
      *,
      checklist:maintenance_checklists(*),
      business_unit:business_units(id, name),
      asset:assets(id, description, serial_number),
      performed_by_profile:profiles!maintenance_records_performed_by_fkey(id, full_name)
    `)
    .order("performed_date", { ascending: false });

  if (filters?.businessUnitId) {
    query = query.eq("business_unit_id", filters.businessUnitId);
  }
  if (filters?.fromDate) {
    query = query.gte("performed_date", filters.fromDate);
  }
  if (filters?.toDate) {
    query = query.lte("performed_date", filters.toDate);
  }

  const { data, error } = await query;

  if (error) throw error;
  return (data || []) as MaintenanceRecord[];
};

export const fetchRecordsPage = async (
  filters?: {
    businessUnitId?: string;
    fromDate?: string;
    toDate?: string;
  },
  pagination: PaginationParams = {},
): Promise<PaginatedResult<MaintenanceRecord>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("maintenance_records")
    .select(
      `
      *,
      checklist:maintenance_checklists(*),
      business_unit:business_units(id, name),
      asset:assets(id, description, serial_number),
      performed_by_profile:profiles!maintenance_records_performed_by_fkey(id, full_name)
    `,
      { count: "exact" },
    )
    .order("performed_date", { ascending: false });

  if (filters?.businessUnitId) {
    query = query.eq("business_unit_id", filters.businessUnitId);
  }
  if (filters?.fromDate) {
    query = query.gte("performed_date", filters.fromDate);
  }
  if (filters?.toDate) {
    query = query.lte("performed_date", filters.toDate);
  }

  const { data, error, count } = await query.range(from, to);

  if (error) throw error;

  return buildPaginatedResult((data || []) as MaintenanceRecord[], count ?? 0, page, pageSize);
};

export const fetchRecordById = async (id: string): Promise<MaintenanceRecord | null> => {
  const { data, error } = await supabase
    .from("maintenance_records")
    .select(`
      *,
      checklist:maintenance_checklists(*),
      business_unit:business_units(id, name),
      asset:assets(id, description, serial_number),
      schedule:maintenance_schedules(
        id,
        asset:assets(id, description, serial_number)
      ),
      performed_by_profile:profiles!maintenance_records_performed_by_fkey(id, full_name)
    `)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;

  if (!data) return null;

  // Ensure we can still show the asset even for older records where asset_id wasn't stored
  const assetFallback = (data as any)?.schedule?.asset ?? null;
  const resolvedAsset = (data as any)?.asset ?? assetFallback;

  // Fetch record items
  const { data: items, error: itemsError } = await supabase
    .from("maintenance_record_items")
    .select(`
      *,
      checklist_item:maintenance_checklist_items(*)
    `)
    .eq("record_id", id)
    .order("created_at");

  if (itemsError) throw itemsError;

  return {
    ...data,
    asset: resolvedAsset,
    items: items || [],
  } as MaintenanceRecord;
};

export const createRecord = async (
  input: CreateMaintenanceRecordInput,
): Promise<MaintenanceRecord> => {
  // Insert the main record
  const { data: record, error: recordError } = await supabase
    .from("maintenance_records")
    .insert({
      schedule_id: input.schedule_id || null,
      asset_id: input.asset_id || null,
      checklist_id: input.checklist_id,
      business_unit_id: input.business_unit_id,
      performed_by: input.performed_by,
      duration_minutes: input.duration_minutes || null,
      general_notes: input.general_notes || null,
      photos: input.photos || [],
    })
    .select()
    .single();

  if (recordError) throw recordError;

  // Insert the record items
  const itemsToInsert = input.items.map((item) => ({
    record_id: record.id,
    checklist_item_id: item.checklist_item_id,
    status: item.status,
    comment: item.comment,
  }));

  const { error: itemsError } = await supabase
    .from("maintenance_record_items")
    .insert(itemsToInsert);

  if (itemsError) throw itemsError;

  // If there was a schedule, mark it as completed
  if (input.schedule_id) {
    await updateScheduleStatus(input.schedule_id, "completado");
  }

  return record as MaintenanceRecord;
};

// Profiles for assignment dropdown
export const fetchProfiles = async (): Promise<{ id: string; full_name: string | null }[]> => {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("is_active", true)
    .order("full_name");

  if (error) throw error;
  return data || [];
};

// ===== Execution draft: persist progress so a maintenance can be resumed =====

/**
 * Inicia la ejecución de un mantenimiento:
 * - marca el schedule como 'en_progreso'
 * - guarda el timestamp en started_at (solo si no existe ya, para no reiniciar el timer al retomar)
 */
export const startExecution = async (scheduleId: string): Promise<void> => {
  const { error } = await supabase
    .from("maintenance_schedules")
    .update({ status: "en_progreso", started_at: new Date().toISOString() })
    .eq("id", scheduleId)
    .is("started_at", null);

  if (error) throw error;
};

/**
 * Recupera el draft guardado (si existe) para un schedule, incluyendo el started_at del schedule.
 */
export const fetchDraft = async (
  scheduleId: string,
): Promise<{ draft: MaintenanceDraft | null; startedAt: string | null }> => {
  const { data, error } = await supabase
    .from("maintenance_drafts")
    .select("*")
    .eq("schedule_id", scheduleId)
    .maybeSingle();

  if (error) throw error;

  const { data: schedule, error: scheduleError } = await supabase
    .from("maintenance_schedules")
    .select("started_at")
    .eq("id", scheduleId)
    .maybeSingle();

  if (scheduleError) throw scheduleError;

  return {
    draft: (data as MaintenanceDraft | null) ?? null,
    startedAt: schedule?.started_at ?? null,
  };
};

/**
 * Guarda (upsert) el avance parcial del checklist.
 */
export const saveDraft = async (input: SaveMaintenanceDraftInput): Promise<void> => {
  const { error } = await supabase.from("maintenance_drafts").upsert(
    {
      schedule_id: input.schedule_id,
      user_id: input.user_id,
      item_states: input.item_states,
      general_notes: input.general_notes || null,
      elapsed_seconds: input.elapsed_seconds,
      last_saved_at: new Date().toISOString(),
    },
    { onConflict: "schedule_id" },
  );

  if (error) throw error;
};

/**
 * Elimina el draft (se llama al completar/finalizar el registro final).
 */
export const deleteDraft = async (scheduleId: string): Promise<void> => {
  const { error } = await supabase
    .from("maintenance_drafts")
    .delete()
    .eq("schedule_id", scheduleId);

  if (error) throw error;
};

import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
import type {
  MeetingMinute,
  MeetingSeries,
  MeetingTemplate,
  MeetingActionItem,
  MeetingMinutesFilters,
  CreateMeetingMinuteInput,
  UpdateMeetingMinuteInput,
} from "@/types/meetings";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveAssignedTo(value: string | null | undefined): {
  assigned_to: string | null;
  guest_assigned_to: string | null;
} {
  if (!value) return { assigned_to: null, guest_assigned_to: null };
  if (UUID_REGEX.test(value)) return { assigned_to: value, guest_assigned_to: null };
  return { assigned_to: null, guest_assigned_to: value };
}

async function fetchProfiles() {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .order("full_name");
  if (error) throw error;
  return data || [];
}

function fetchMinutesBaseQuery() {
  return supabase
    .from("meeting_minutes")
    .select(`
      *,
      creator:profiles!meeting_minutes_created_by_fkey(id, full_name),
      signer:profiles!meeting_minutes_signed_by_fkey(id, full_name),
      series:meeting_series(*),
      template:meeting_templates(*)
    `)
    .order("date", { ascending: false });
}

export const meetingMinutesService = {
  async fetchPage(
    filters: MeetingMinutesFilters = {},
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<MeetingMinute>> {
    const { page, pageSize, from, to } = normalizePagination(pagination);

    let query = supabase
      .from("meeting_minutes")
      .select(
        `*,
        creator:profiles!meeting_minutes_created_by_fkey(id, full_name),
        signer:profiles!meeting_minutes_signed_by_fkey(id, full_name),
        series:meeting_series(*),
        template:meeting_templates(*)`,
        { count: "exact" },
      );

    if (filters?.search) {
      query = query.ilike("title", `%${filters.search}%`);
    }
    if (filters?.status && filters.status !== "todas") {
      query = query.eq("status", filters.status);
    }
    if (filters?.series_id) {
      query = query.eq("series_id", filters.series_id);
    }
    if (filters?.date_from) {
      query = query.gte("date", filters.date_from);
    }
    if (filters?.date_to) {
      query = query.lte("date", filters.date_to);
    }
    if (filters?.meeting_type) {
      query = query.eq("meeting_type", filters.meeting_type as string);
    }
    if (filters?.meeting_scope) {
      query = query.eq("meeting_scope", filters.meeting_scope as string);
    }

    const { data, error, count } = await query
      .order("date", { ascending: false })
      .range(from, to);

    if (error) throw error;

    return buildPaginatedResult((data ?? []) as MeetingMinute[], count ?? 0, page, pageSize);
  },

  async fetchAll(filters?: MeetingMinutesFilters): Promise<MeetingMinute[]> {
    let query = fetchMinutesBaseQuery();

    if (filters?.search) {
      query = query.ilike("title", `%${filters.search}%`);
    }
    if (filters?.status && filters.status !== "todas") {
      query = query.eq("status", filters.status);
    }
    if (filters?.series_id) {
      query = query.eq("series_id", filters.series_id);
    }
    if (filters?.date_from) {
      query = query.gte("date", filters.date_from);
    }
    if (filters?.date_to) {
      query = query.lte("date", filters.date_to);
    }
    if (filters?.meeting_type) {
      query = query.eq("meeting_type", filters.meeting_type as string);
    }
    if (filters?.meeting_scope) {
      query = query.eq("meeting_scope", filters.meeting_scope as string);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  /** Reuniones internas L10 de Komanda exclusivamente (dominio EOS). */
  async fetchInternalL10(): Promise<MeetingMinute[]> {
    const { data, error } = await supabase
      .from("meeting_minutes")
      .select(`
        *,
        creator:profiles!meeting_minutes_created_by_fkey(id, full_name),
        signer:profiles!meeting_minutes_signed_by_fkey(id, full_name),
        series:meeting_series(*),
        template:meeting_templates(*)
      `)
      .eq("meeting_type", "l10")
      .eq("meeting_scope", "internal")
      .order("date", { ascending: false });

    if (error) throw error;
    return ((data ?? []) as MeetingMinute[]).filter(
      (minuta) => minuta.meeting_type === "l10" && minuta.meeting_scope === "internal",
    );
  },

  async fetchById(id: string): Promise<MeetingMinute | null> {
    console.log("🔍 fetchById - fetching meeting:", id);
    const { data, error } = await supabase
      .from("meeting_minutes")
      .select(`
        *,
        creator:profiles!meeting_minutes_created_by_fkey(id, full_name),
        signer:profiles!meeting_minutes_signed_by_fkey(id, full_name),
        series:meeting_series(*),
        template:meeting_templates(*),
        attendees:meeting_attendees(
          *,
          profile:profiles(id, full_name, username)
        ),
        agenda_items:meeting_agenda_items(*).order('sort_order')
      `)
      .eq("id", id)
      .maybeSingle();

    if (error) {
      console.error("❌ fetchById error:", error);
      throw error;
    }

    console.log("🔍 fetchById - querying action_items for meeting_id:", id);
    const { data: actionItems, error: actionError } = await supabase
      .from("meeting_action_items")
      .select("*")
      .eq("meeting_id", id)
      .order("created_at");

    if (actionError) {
      console.error("❌ fetchById action_items error:", actionError);
    } else {
      console.log("🔍 fetchById - action_items count:", actionItems?.length);
    }

    let assigneeData: any[] = [];
    if (actionItems && actionItems.length > 0) {
      const assignedIds = actionItems.filter((a) => a.assigned_to).map((a) => a.assigned_to);
      if (assignedIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", assignedIds);
        assigneeData = profiles || [];
      }
    }

    const actionItemsWithAssignee =
      actionItems?.map((item) => ({
        ...item,
        assignee: assigneeData.find((p) => p.id === item.assigned_to) || null,
        guest_assigned_to: item.guest_assigned_to || null,
      })) || [];

    const meetingWithActions = { ...data, action_items: actionItemsWithAssignee };
    console.log("🔍 fetchById - FULL response:", JSON.stringify(meetingWithActions, null, 2));
    return meetingWithActions;
  },

  async create(input: CreateMeetingMinuteInput): Promise<string> {
    console.log("📝 Create meeting - action_items received:", input.action_items);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const { attendees, agenda_items, action_items, ...minuteData } = input;
    const meetingType = minuteData.meeting_type === "l10" ? "l10" : "external";
    const meetingScope = meetingType === "l10" ? "internal" : "external";

    const { data: minute, error: minuteError } = await supabase
      .from("meeting_minutes")
      .insert({
        ...minuteData,
        meeting_type: meetingType,
        meeting_scope: meetingScope,
        status: minuteData.status || "borrador",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (minuteError) throw minuteError;
    const meetingId = minute.id;

    // Parallel writes for attendees, agenda_items, and action_items (independent after meetingId is known)
    const tasks: Promise<unknown>[] = [];
    if (attendees.length > 0) {
      tasks.push(
        supabase
          .from("meeting_attendees")
          .insert(
            attendees.map((a) => ({
              meeting_id: meetingId,
              user_id: a.user_id || null,
              guest_name: a.guest_name || null,
              guest_email: a.guest_email || null,
              role: a.role || null,
              status: a.status || "presente",
            })),
          )
          .then(({ error }) => {
            if (error) throw error;
          })
      );
    }
    if (agenda_items.length > 0) {
      tasks.push(
        supabase
          .from("meeting_agenda_items")
          .insert(
            agenda_items.map((a) => ({
              meeting_id: meetingId,
              title: a.title,
              description: a.description || null,
              sort_order: a.sort_order,
              duration_minutes: a.duration_minutes || null,
            })),
          )
          .then(({ error }) => {
            if (error) throw error;
          })
      );
    }
    if (action_items.length > 0) {
      const itemsToInsert = action_items.map((a) => {
        const resolved = resolveAssignedTo(a.assigned_to);
        return {
          meeting_id: meetingId,
          description: a.description,
          assigned_to: resolved.assigned_to,
          guest_assigned_to: resolved.guest_assigned_to,
          deadline: a.deadline || null,
          priority: a.priority || "media",
        };
      });
      console.log("📝 Inserting action_items:", itemsToInsert);
      tasks.push(
        supabase
          .from("meeting_action_items")
          .insert(itemsToInsert)
          .then(({ error }) => {
            if (error) {
              console.error("❌ Error inserting action_items:", error);
              throw error;
            }
          })
      );
    }
    await Promise.allSettled(tasks);

    return meetingId;
  },

  async update(id: string, input: UpdateMeetingMinuteInput): Promise<void> {
    console.log("📝 Update meeting - action_items received:", input.action_items);
    const { attendees, agenda_items, action_items, ...minuteData } = input;
    if (minuteData.meeting_type !== undefined || minuteData.meeting_scope !== undefined) {
      const meetingType = minuteData.meeting_type === "l10" ? "l10" : "external";
      minuteData.meeting_type = meetingType;
      minuteData.meeting_scope = meetingType === "l10" ? "internal" : "external";
    }

    // 1. Update meeting_minutes and delete existing attendees/agenda_items in parallel (independent)
    const tasks: Promise<unknown>[] = [];
    if (Object.keys(minuteData).length > 0) {
      minuteData.updated_at = nowUTC();
      tasks.push(
        supabase
          .from("meeting_minutes")
          .update(minuteData)
          .eq("id", id)
          .then(({ error }) => {
            if (error) throw error;
          })
      );
    }
    if (attendees) {
      tasks.push(
        supabase
          .from("meeting_attendees")
          .delete()
          .eq("meeting_id", id)
          .then(({ error }) => {
            if (error) throw error;
          })
      );
    }
    if (agenda_items) {
      tasks.push(
        supabase
          .from("meeting_agenda_items")
          .delete()
          .eq("meeting_id", id)
          .then(({ error }) => {
            if (error) throw error;
          })
      );
    }
    await Promise.allSettled(tasks);

    // 2. Insert attendees and agenda_items in parallel (after deletes)
    const insertTasks: Promise<unknown>[] = [];
    if (attendees && attendees.length > 0) {
      insertTasks.push(
        supabase
          .from("meeting_attendees")
          .insert(
            attendees.map((a) => ({
              meeting_id: id,
              user_id: a.user_id || null,
              guest_name: a.guest_name || null,
              guest_email: a.guest_email || null,
              role: a.role || null,
              status: a.status || "presente",
            })),
          )
          .then(({ error }) => {
            if (error) throw error;
          })
      );
    }
    if (agenda_items && agenda_items.length > 0) {
      insertTasks.push(
        supabase
          .from("meeting_agenda_items")
          .insert(
            agenda_items.map((a) => ({
              meeting_id: id,
              title: a.title,
              description: a.description || null,
              sort_order: a.sort_order,
              duration_minutes: a.duration_minutes || null,
            })),
          )
          .then(({ error }) => {
            if (error) throw error;
          })
      );
    }
    await Promise.allSettled(insertTasks);

    if (action_items) {
      const existingIds = new Set(
        action_items.filter((a) => (a as any).id).map((a) => (a as any).id),
      );
      const { data: currentItems } = await supabase
        .from("meeting_action_items")
        .select("id")
        .eq("meeting_id", id);
      const idsToDelete = (currentItems || [])
        .filter((item) => !existingIds.has(item.id))
        .map((item) => item.id);

      for (const a of action_items) {
        const resolved = resolveAssignedTo(a.assigned_to);
        const sanitized = {
          description: a.description,
          assigned_to: resolved.assigned_to,
          guest_assigned_to: resolved.guest_assigned_to,
          deadline: a.deadline || null,
          priority: a.priority || "media",
        };

        if ((a as any).id) {
          const { error } = await supabase
            .from("meeting_action_items")
            .update(sanitized)
            .eq("id", (a as any).id);
          if (error) {
            console.error("❌ Error updating action_item:", error);
            throw error;
          }
        } else {
          const { error } = await supabase
            .from("meeting_action_items")
            .insert({ ...sanitized, meeting_id: id });
          if (error) {
            console.error("❌ Error inserting action_item:", error);
            throw error;
          }
        }
      }

      if (idsToDelete.length > 0) {
        const { error } = await supabase
          .from("meeting_action_items")
          .delete()
          .in("id", idsToDelete);
        if (error) {
          console.error("❌ Error deleting removed action_items:", error);
          throw error;
        }
      }
    }
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from("meeting_minutes").delete().eq("id", id);
    if (error) throw error;
  },

  async updateActionItemStatus(id: string, status: MeetingActionItem["status"]): Promise<void> {
    const updateData: Record<string, any> = { status, updated_at: nowUTC() };
    if (status === "completada") {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      updateData.completed_at = nowUTC();
      updateData.completed_by = user?.id || null;
    }
    const { error } = await supabase.from("meeting_action_items").update(updateData).eq("id", id);
    if (error) throw error;

    // Bidirectional sync: actualizar estado del acuerdo vinculado
    const actionStatusToAcuerdoEstado: Record<string, string> = {
      pendiente: "pendiente",
      en_progreso: "en_proceso",
      completada: "completado",
      cancelada: "cancelado",
    };

    const acuerdoEstado = actionStatusToAcuerdoEstado[status];
    if (acuerdoEstado) {
      const { data: item } = await supabase
        .from("meeting_action_items")
        .select("acuerdo_id")
        .eq("id", id)
        .maybeSingle();

      if (item?.acuerdo_id) {
        const acUpdateData: Record<string, any> = { estado: acuerdoEstado, updated_at: nowUTC() };
        if (acuerdoEstado === "completado") {
          acUpdateData.fecha_completado = nowUTC();
          acUpdateData.porcentaje_avance = 100;
        }
        await supabase.from("acuerdos").update(acUpdateData).eq("id", item.acuerdo_id);
      }
    }
  },

  async linkToTicket(actionItemId: string, ticketId: string): Promise<void> {
    const { error } = await supabase
      .from("meeting_action_tickets")
      .insert({ action_item_id: actionItemId, ticket_id: ticketId });
    if (error) throw error;
  },

  async linkToMaintenance(actionItemId: string, maintenanceId: string): Promise<void> {
    const { error } = await supabase
      .from("meeting_action_maintenance")
      .insert({ action_item_id: actionItemId, maintenance_id: maintenanceId });
    if (error) throw error;
  },

  async sendEmail(
    meetingId: string,
    selectedAttendees: { user_id?: string; guest_name?: string; guest_email?: string }[],
  ): Promise<void> {
    const { data: meeting } = await supabase
      .from("meeting_minutes")
      .select(`
        *,
        creator:profiles!meeting_minutes_created_by_fkey(id, full_name),
        signer:profiles!meeting_minutes_signed_by_fkey(id, full_name),
        attendees:meeting_attendees(
          *,
          profile:profiles(id, full_name, username)
        ),
        agenda_items:meeting_agenda_items(
          *
        ),
        action_items:meeting_action_items(
          *,
          assignee:profiles!meeting_action_items_assigned_to_fkey(id, full_name)
        )
      `)
      .eq("id", meetingId)
      .single();

    if (!meeting) throw new Error("Minuta no encontrada");

    const userIds = selectedAttendees.filter((a) => a.user_id).map((a) => a.user_id!);

    const { data: userProfiles } = await supabase
      .from("profiles")
      .select("id, full_name, username")
      .in("id", userIds);

    const recipients: {
      user_id?: string;
      guest_name?: string | null;
      full_name: string | null;
      email: string | null;
    }[] = [];

    if (userProfiles) {
      for (const p of userProfiles) {
        recipients.push({ user_id: p.id, full_name: p.full_name, email: p.username });
      }
    }

    for (const a of selectedAttendees) {
      if (!a.user_id && a.guest_email) {
        recipients.push({
          guest_name: a.guest_name,
          full_name: a.guest_name || "Invitado",
          email: a.guest_email,
        });
      }
    }

    if (recipients.length === 0) throw new Error("No hay destinatarios con correo");

    await supabase.functions.invoke("send-meeting-email", {
      body: {
        meeting,
        recipients,
      },
    });
  },

  async fetchSeries(): Promise<MeetingSeries[]> {
    const { data, error } = await supabase.from("meeting_series").select("*").order("name");
    if (error) throw error;
    return data || [];
  },

  async createSeries(input: {
    name: string;
    description?: string | null;
    frequency?: string | null;
  }): Promise<string> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");
    const { data, error } = await supabase
      .from("meeting_series")
      .insert({ ...input, created_by: user.id })
      .select("id")
      .single();
    if (error) throw error;
    return data.id;
  },

  async updateSeries(
    id: string,
    input: { name?: string; description?: string | null; frequency?: string | null },
  ): Promise<void> {
    const { error } = await supabase
      .from("meeting_series")
      .update({ ...input, updated_at: nowUTC() })
      .eq("id", id);
    if (error) throw error;
  },

  async deleteSeries(id: string): Promise<void> {
    const { error } = await supabase.from("meeting_series").delete().eq("id", id);
    if (error) throw error;
  },

  async fetchTemplates(): Promise<MeetingTemplate[]> {
    const { data, error } = await supabase.from("meeting_templates").select("*").order("name");
    if (error) throw error;
    return data || [];
  },

  async createTemplate(input: {
    name: string;
    description?: string | null;
    default_location?: string | null;
    default_agenda?: any;
  }): Promise<string> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");
    const { data, error } = await supabase
      .from("meeting_templates")
      .insert({ ...input, created_by: user.id })
      .select("id")
      .single();
    if (error) throw error;
    return data.id;
  },

  async updateTemplate(
    id: string,
    input: {
      name?: string;
      description?: string | null;
      default_location?: string | null;
      default_agenda?: any;
    },
  ): Promise<void> {
    const { error } = await supabase
      .from("meeting_templates")
      .update({ ...input, updated_at: nowUTC() })
      .eq("id", id);
    if (error) throw error;
  },

  async deleteTemplate(id: string): Promise<void> {
    const { error } = await supabase.from("meeting_templates").delete().eq("id", id);
    if (error) throw error;
  },

  async syncActionItemsToAcuerdos(meetingId: string): Promise<number> {
    const { data: actionItems, error } = await supabase
      .from("meeting_action_items")
      .select("*")
      .eq("meeting_id", meetingId)
      .is("acuerdo_id", null);

    if (error) throw error;
    if (!actionItems || actionItems.length === 0) return 0;

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const profiles = await fetchProfiles();

    const priorityMap: Record<string, string> = {
      baja: "baja",
      media: "media",
      alta: "alta",
      urgente: "critica",
    };

    const statusMap: Record<string, string> = {
      pendiente: "pendiente",
      en_progreso: "en_proceso",
      completada: "completado",
      cancelada: "cancelado",
    };

    let createdCount = 0;

    for (const item of actionItems) {
      let responsableId: string | null = item.assigned_to;

      if (!responsableId && item.guest_assigned_to) {
        const profile = profiles.find(
          (p) => p.full_name?.toLowerCase().trim() === item.guest_assigned_to!.toLowerCase().trim(),
        );
        if (profile) {
          responsableId = profile.id;
        }
      }

      const estado = statusMap[item.status] || "pendiente";

      const { data: acuerdo, error: acError } = await supabase
        .from("acuerdos")
        .insert({
          titulo: item.description,
          responsable_principal: responsableId,
          guest_responsable: !responsableId ? item.guest_assigned_to : null,
          prioridad: priorityMap[item.priority] || "media",
          fecha_compromiso: item.deadline || null,
          estado,
          origen: "minuta",
          origen_id: meetingId,
          created_by: user.id,
        })
        .select("id")
        .single();

      if (acError) {
        console.error("Error creating acuerdo from action item:", acError);
        continue;
      }

      const { error: relError } = await supabase.from("acuerdo_relaciones").insert({
        acuerdo_id: acuerdo.id,
        entidad_tipo: "minuta",
        entidad_id: meetingId,
      });

      if (relError && relError.code !== "23505") {
        console.error("Error creating relation:", relError);
      }

      const { error: updError } = await supabase
        .from("meeting_action_items")
        .update({ acuerdo_id: acuerdo.id, updated_at: nowUTC() })
        .eq("id", item.id);

      if (updError) {
        console.error("Error updating action item acuerdo_id:", updError);
        continue;
      }

      // Notificación de asignación al responsable
      if (item.assigned_to) {
        await supabase.from("acuerdo_notificaciones").insert({
          acuerdo_id: acuerdo.id,
          tipo: "asignacion",
          user_id: item.assigned_to,
        });
      }

      createdCount++;
    }

    return createdCount;
  },

  async countPendingSyncMeetings(): Promise<number> {
    const { data, error } = await supabase
      .from("meeting_minutes")
      .select(`
        id,
        action_items:meeting_action_items!inner(acuerdo_id)
      `)
      .in("status", ["publicada", "firmada"])
      .is("action_items.acuerdo_id", null);

    if (error) throw error;
    return data?.length || 0;
  },

  async syncAllPendingActionItems(): Promise<{ synced: number; meetings: number }> {
    const { data: meetings, error } = await supabase
      .from("meeting_minutes")
      .select("id, title")
      .in("status", ["publicada", "firmada"])
      .order("date", { ascending: false });

    if (error) throw error;
    if (!meetings || meetings.length === 0) return { synced: 0, meetings: 0 };

    let totalSynced = 0;
    let syncedMeetings = 0;

    for (const meeting of meetings) {
      try {
        const count = await this.syncActionItemsToAcuerdos(meeting.id);
        if (count > 0) {
          totalSynced += count;
          syncedMeetings++;
        }
      } catch (err) {
        console.error(`Error syncing meeting ${meeting.id} (${meeting.title}):`, err);
      }
    }

    return { synced: totalSynced, meetings: syncedMeetings };
  },

  async fetchProfiles() {
    return fetchProfiles();
  },
};

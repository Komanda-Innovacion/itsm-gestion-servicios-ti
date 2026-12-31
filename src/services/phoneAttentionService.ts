import { supabase } from "@/integrations/supabase/client";
import {
  Ticket,
  Contact,
  AccessibleBranch,
  PhoneAttentionResult,
  PhoneAttentionType,
  TicketPhoneAttention,
} from "@/types/helpdesk";
import { buildIlikeOrFilter, sanitizeSearchTerm } from "@/lib/postgrestSearch";
import { notificationService } from "./notificationService";

/** Técnico asignable (admin/owner/tecnico activo). */
export interface TecnicoAsignable {
  id: string;
  full_name: string | null;
  username: string | null;
  role: string;
}

export interface CreatePhoneTicketData {
  contact_id: string;
  branch_id: string;
  title: string;
  description: string;
  category_id?: string | null;
  incident_severity?: "critical" | "high" | "medium" | "low";
  assigned_to?: string;
  asset_id?: string;
  // Call details
  call_date?: string;
  call_start_time?: string;
  call_end_time?: string;
  call_duration_minutes?: number;
  receiver_technician_id?: string;
  // Attention details
  attention_type?: PhoneAttentionType;
  result?: PhoneAttentionResult;
  diagnosis?: string;
  activities_performed?: string;
  solution_applied?: string;
  notes?: string;
}

export interface PhoneTicketResult {
  ticket_id: string;
  ticket_number: string;
  attention_id: string;
  status: string;
  channel: string;
  calculated_priority: string;
}

export const phoneAttentionService = {
  /**
   * Crear un ticket con atención telefónica de forma transaccional
   */
  async createTicketWithPhoneAttention(
    data: CreatePhoneTicketData
  ): Promise<PhoneTicketResult> {
    const { data: result, error } = await supabase.rpc(
      "create_phone_ticket",
      {
        p_contact_id: data.contact_id,
        p_branch_id: data.branch_id,
        p_title: data.title,
        p_description: data.description,
        p_category_id: data.category_id || null,
        p_incident_severity: data.incident_severity || "medium",
        p_assigned_to: data.assigned_to || null,
        p_asset_id: data.asset_id || null,
        p_call_date: data.call_date || new Date().toISOString(),
        p_call_start_time: data.call_start_time || null,
        p_call_end_time: data.call_end_time || null,
        p_call_duration_minutes: data.call_duration_minutes || null,
        p_receiver_technician_id: data.receiver_technician_id || null,
        p_attention_type: data.attention_type || "support",
        p_result: data.result || "requires_follow_up",
        p_diagnosis: data.diagnosis || null,
        p_activities_performed: data.activities_performed || null,
        p_solution_applied: data.solution_applied || null,
        p_notes: data.notes || null,
      }
    );

    if (error) throw error;

    const row = Array.isArray(result) ? result[0] : result;

    // La RPC crea el ticket ya con `assigned_to`, pero no dispara el correo de
    // asignación: se notifica aquí al contacto (y push al técnico) sin hacer
    // fallar el alta si la notificación no se puede completar.
    if (data.assigned_to) {
      try {
        const [{ data: contacto }, { data: tecnico }] = await Promise.all([
          supabase
            .from("contacts")
            .select("email, full_name")
            .eq("id", data.contact_id)
            .single(),
          supabase
            .from("profiles")
            .select("full_name, username")
            .eq("id", data.assigned_to)
            .single(),
        ]);

        await notificationService.notifyTicketAssigned(
          row.ticket_id,
          row.ticket_number,
          data.assigned_to,
          (contacto as any)?.email || undefined,
          (contacto as any)?.full_name || undefined,
          data.title,
          (tecnico as any)?.full_name || (tecnico as any)?.username || "Un técnico",
        );
      } catch (notifyError) {
        console.error("No se pudo notificar la asignación del ticket telefónico:", notifyError);
      }
    }

    return {
      ticket_id: row.ticket_id,
      ticket_number: row.ticket_number,
      attention_id: row.attention_id,
      status: row.status,
      channel: row.channel,
      calculated_priority: row.calculated_priority,
    };
  },

  /**
   * Calcular duración de llamada automáticamente
   */
  async calculateCallDuration(
    startTime: string,
    endTime: string
  ): Promise<number | null> {
    const { data, error } = await supabase.rpc(
      "calculate_call_duration",
      {
        p_start_time: startTime,
        p_end_time: endTime,
      }
    );

    if (error) throw error;
    return data;
  },

  /**
   * Obtener atención telefónica por ID
   */
  async fetchById(id: string): Promise<TicketPhoneAttention | null> {
    const { data, error } = await supabase
      .from("ticket_phone_attentions")
      .select(`
        *,
        receiver_profile:receiver_technician_id(full_name, username),
        responsible_profile:responsible_technician_id(full_name, username)
      `)
      .eq("id", id)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as any as TicketPhoneAttention;
  },

  /**
   * Obtener atención telefónica por ticket_id
   */
  async fetchByTicketId(
    ticketId: string
  ): Promise<TicketPhoneAttention | null> {
    const { data, error } = await supabase
      .from("ticket_phone_attentions")
      .select(`
        *,
        receiver_profile:receiver_technician_id(full_name, username),
        responsible_profile:responsible_technician_id(full_name, username)
      `)
      .eq("ticket_id", ticketId)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as any as TicketPhoneAttention;
  },

  /**
   * Actualizar atención telefónica
   */
  async update(
    id: string,
    updates: Partial<TicketPhoneAttention>
  ): Promise<TicketPhoneAttention> {
    const { data, error } = await supabase
      .from("ticket_phone_attentions")
      .update(updates as any)
      .eq("id", id)
      .select(`
        *,
        receiver_profile:receiver_technician_id(full_name, username),
        responsible_profile:responsible_technician_id(full_name, username)
      `)
      .single();

    if (error) throw error;
    return data as any as TicketPhoneAttention;
  },

  /**
   * Buscar contactos para el formulario
   */
  async searchContacts(query: string, limit = 10): Promise<Contact[]> {
    const term = sanitizeSearchTerm(query);
    if (!term) return [];

    const { data, error } = await supabase
      .from("contacts")
      .select(`
        *,
        accounts!inner(commercial_name)
      `)
      .eq("is_active", true)
      .or(
        buildIlikeOrFilter(term, [
          "full_name",
          "email",
          "phone",
          "accounts.commercial_name",
        ])
      )
      .order("full_name")
      .limit(limit);

    if (error) throw error;
    return data as any as Contact[];
  },

  /**
   * Obtener sucursales accesibles para un contacto.
   * La RPC devuelve AccessibleBranch (branch_id/branch_name), no Branch.
   */
  async getAccessibleBranches(contactId: string): Promise<AccessibleBranch[]> {
    const { data, error } = await supabase.rpc(
      "get_contact_accessible_branches",
      {
        p_contact_id: contactId,
      }
    );

    if (error) throw error;
    return data as any as AccessibleBranch[];
  },

  /**
   * Obtener usuarios técnicos para asignación
   */
  async fetchTechnicians(): Promise<TecnicoAsignable[]> {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, username, role")
      .in("role", ["admin", "tecnico", "owner"])
      .eq("is_active", true);

    if (error) throw error;
    return data as any as TecnicoAsignable[];
  },
};
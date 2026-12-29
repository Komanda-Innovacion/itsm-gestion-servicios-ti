import { supabase } from "@/integrations/supabase/client";
import { TicketPriorityCalculation, IncidentSeverity } from "@/types/helpdesk";

export const ticketPriorityService = {
  /**
   * Calcula la prioridad automática de un ticket basado en la sucursal y severidad
   * @param branchId - ID de la sucursal
   * @param incidentSeverity - Severidad del incidente: 'critical' | 'high' | 'medium' | 'low'
   */
  async calculate(
    branchId: string,
    incidentSeverity: IncidentSeverity = "medium"
  ): Promise<TicketPriorityCalculation> {
    const { data, error } = await supabase.rpc("calculate_ticket_priority", {
      p_branch_id: branchId,
      p_incident_severity: incidentSeverity,
    });

    if (error) throw error;
    
    const result = (data as TicketPriorityCalculation[])[0];
    if (!result) {
      throw new Error("No se pudo calcular la prioridad");
    }
    
    return result;
  },

  /**
   * Resuelve el contexto B2B de un contacto (sucursal accesible con póliza
   * activa de mayor peso y prioridad/SLA calculados). Se usa al vincular un
   * contacto a un ticket existente para reflejar la póliza vigente.
   */
  async resolveContactContext(
    contactId: string,
    incidentSeverity: IncidentSeverity = "medium"
  ): Promise<{
    branch_id: string | null;
    calculated_priority: TicketPriorityCalculation["calculated_priority"] | null;
    sla_due_at: string | null;
    requires_admin_clearance: boolean;
    policy_tier: string | null;
    incident_severity: IncidentSeverity;
  } | null> {
    const { data, error } = await (supabase as any).rpc("resolve_contact_ticket_context", {
      p_contact_id: contactId,
      p_incident_severity: incidentSeverity,
    });

    if (error) throw error;

    const row = Array.isArray(data) ? data[0] : data;
    return row ?? null;
  },

  /**
   * Calcula prioridad y retorna solo los campos necesarios para crear ticket
   */
  async calculateForTicketCreation(
    branchId: string,
    incidentSeverity: IncidentSeverity = "medium"
  ): Promise<{
    calculated_priority: TicketPriorityCalculation["calculated_priority"];
    sla_due_at: string;
    requires_admin_clearance: boolean;
    policy_tier_snapshot: string;
    policy_name: string;
  }> {
    const result = await this.calculate(branchId, incidentSeverity);
    return {
      calculated_priority: result.calculated_priority,
      sla_due_at: result.sla_due_at,
      requires_admin_clearance: result.requires_admin_clearance,
      policy_tier_snapshot: result.policy_tier,
      policy_name: result.policy_name,
    };
  },

  /** Mapear prioridad legacy a calculada (para migración) */
  mapLegacyPriority(legacyPriority: "baja" | "media" | "alta" | "critica"): TicketPriorityCalculation["calculated_priority"] {
    const map: Record<string, TicketPriorityCalculation["calculated_priority"]> = {
      critica: "P1_CRITICAL",
      alta: "P2_HIGH",
      media: "P3_MEDIUM",
      baja: "P4_LOW",
    };
    return map[legacyPriority] || "P4_LOW";
  },

  /** Obtener configuración visual para prioridad calculada */
  getPriorityConfig(priority: TicketPriorityCalculation["calculated_priority"] | null | undefined) {
    const configs: Record<TicketPriorityCalculation["calculated_priority"], { 
      label: string; 
      shortLabel: string;
      color: string; 
      bgColor: string; 
      borderColor: string;
      dotColor: string;
    }> = {
      P1_CRITICAL: { label: "P1 Crítica", shortLabel: "P1", color: "text-red-700", bgColor: "bg-red-100", borderColor: "border-red-300", dotColor: "bg-red-500" },
      P2_HIGH:     { label: "P2 Alta",    shortLabel: "P2", color: "text-orange-700", bgColor: "bg-orange-100", borderColor: "border-orange-300", dotColor: "bg-orange-500" },
      P3_MEDIUM:   { label: "P3 Media",   shortLabel: "P3", color: "text-blue-700", bgColor: "bg-blue-100", borderColor: "border-blue-300", dotColor: "bg-blue-500" },
      P4_LOW:      { label: "P4 Baja",    shortLabel: "P4", color: "text-gray-700", bgColor: "bg-gray-100", borderColor: "border-gray-300", dotColor: "bg-gray-400" },
    };
    return priority ? configs[priority] : { label: "—", shortLabel: "—", color: "text-muted-foreground", bgColor: "bg-transparent", borderColor: "border-transparent", dotColor: "bg-transparent" };
  },
};
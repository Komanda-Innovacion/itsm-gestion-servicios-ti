import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { NOMBRE_PLANTILLA_L10 } from "@/services/eosService";
import { formatearFechaISO } from "@/lib/eos";
import type { EosProximaL10, EosTodoVencido } from "@/types/eos";

const cliente = supabase as unknown as SupabaseClient;

function normalizarTemplate(valor: unknown): { name?: string } | null {
  if (!valor) return null;
  const item = Array.isArray(valor) ? valor[0] : valor;
  if (!item || typeof item !== "object") return null;
  const nombre = (item as { name?: unknown }).name;
  return typeof nombre === "string" ? { name: nombre } : null;
}

export const eosDashboardService = {
  /** To-Dos de minutas con fecha límite anterior a hoy y sin completar. */
  async fetchTodosVencidos(): Promise<EosTodoVencido[]> {
    const hoy = formatearFechaISO(new Date());
    const { data, error } = await cliente
      .from("meeting_action_items")
      .select(
        "id, description, deadline, status, assigned_to, guest_assigned_to, meeting:meeting_minutes!inner(meeting_type, meeting_scope)",
      )
      .eq("meeting.meeting_type", "l10")
      .eq("meeting.meeting_scope", "internal")
      .lt("deadline", hoy)
      .in("status", ["pendiente", "en_progreso"])
      .order("deadline", { ascending: true });

    if (error) throw error;
    return ((data ?? []) as Array<Record<string, unknown>>).map((fila) => ({
      id: String(fila.id ?? ""),
      descripcion: typeof fila.description === "string" ? fila.description : "",
      fecha_limite: typeof fila.deadline === "string" ? fila.deadline : null,
      estado: typeof fila.status === "string" ? fila.status : "pendiente",
      responsable:
        typeof fila.guest_assigned_to === "string"
          ? fila.guest_assigned_to
          : typeof fila.assigned_to === "string"
            ? fila.assigned_to
            : null,
    }));
  },

  /** Próxima L10 programada (minuta con plantilla L10 y fecha futura). */
  async fetchProximaL10(): Promise<EosProximaL10 | null> {
    const ahora = new Date().toISOString();
    const { data, error } = await cliente
      .from("meeting_minutes")
      .select("id, title, date, template:meeting_templates(name)")
      .eq("meeting_type", "l10")
      .eq("meeting_scope", "internal")
      .gte("date", ahora)
      .order("date", { ascending: true })
      .limit(200);

    if (error) throw error;
    const filas = (data ?? []) as Array<Record<string, unknown>>;
    const l10 = filas.find((fila) => {
      const template = normalizarTemplate(fila.template ?? fila.meeting_templates);
      return template?.name === NOMBRE_PLANTILLA_L10;
    });
    if (!l10) return null;

    return {
      id: String(l10.id ?? ""),
      titulo: typeof l10.title === "string" ? l10.title : NOMBRE_PLANTILLA_L10,
      fecha: typeof l10.date === "string" ? l10.date : ahora,
    };
  },
};

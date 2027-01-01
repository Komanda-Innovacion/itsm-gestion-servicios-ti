import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { acuerdoService } from "@/services/acuerdoService";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import type { EosIssue, EosIssueEstado, EosIssuePrioridad } from "@/types/eos";
import type { ResolucionIssueFormValues } from "@/schemas/eosSchema";

const cliente = supabase as unknown as SupabaseClient;

export const NOMBRE_PLANTILLA_L10 = "L10 (EOS)";

export interface ActualizarIssueInput {
  titulo: string;
  descripcion?: string | null;
  prioridad: EosIssuePrioridad;
  owner_id?: string | null;
}

export const eosService = {
  async actualizarIssue(id: string, input: ActualizarIssueInput): Promise<void> {
    const { error } = await cliente
      .from("eos_issues")
      .update({
        titulo: input.titulo,
        descripcion: input.descripcion || null,
        prioridad: input.prioridad,
        owner_id: input.owner_id || null,
        updated_at: nowUTC(),
      })
      .eq("id", id);

    if (error) throw error;
  },

  async actualizarEstadoIssue(id: string, estado: EosIssueEstado): Promise<void> {
    const { error } = await cliente
      .from("eos_issues")
      .update({ estado, updated_at: nowUTC() })
      .eq("id", id);

    if (error) throw error;
  },

  async resolverIssue(id: string, input: ResolucionIssueFormValues): Promise<void> {
    const ahora = nowUTC();
    const { error } = await cliente
      .from("eos_issues")
      .update({
        estado: "resuelto",
        causa_raiz: input.causa_raiz.trim(),
        resolucion: input.resolucion.trim(),
        fecha_resolucion: ahora,
        updated_at: ahora,
      })
      .eq("id", id);

    if (error) throw error;
  },

  async convertirIssueEnAcuerdo(issue: EosIssue): Promise<string> {
    const acuerdoId = await acuerdoService.create({
      titulo: issue.titulo,
      descripcion: issue.descripcion ?? null,
      responsable_principal: issue.owner_id ?? null,
      prioridad: issue.prioridad,
      origen: "otro",
      origen_id: issue.id,
    });

    const { error } = await cliente
      .from("eos_issues")
      .update({ acuerdo_id: acuerdoId, updated_at: nowUTC() })
      .eq("id", issue.id);

    if (error) {
      await acuerdoService.delete(acuerdoId).catch(() => undefined);
      throw error;
    }

    return acuerdoId;
  },

  async crearMinutaL10(fechaISO: string): Promise<string> {
    const plantillas = await meetingMinutesService.fetchTemplates();
    const plantilla = plantillas.find((item) => item.name === NOMBRE_PLANTILLA_L10);

    if (!plantilla) {
      throw new Error(
        `No existe la plantilla "${NOMBRE_PLANTILLA_L10}". Verifica que la migración de plantilla L10 esté aplicada.`,
      );
    }

    const agenda = (plantilla.default_agenda ?? []).map((item, index) => ({
      title: item.title,
      sort_order: index,
      duration_minutes: item.duration_minutes ?? 5,
    }));

    return meetingMinutesService.create({
      title: `${NOMBRE_PLANTILLA_L10} — ${fechaISO}`,
      date: `${fechaISO}T16:00:00.000Z`,
      end_time: `${fechaISO}T17:30:00.000Z`,
      template_id: plantilla.id,
      status: "borrador",
      meeting_type: "l10",
      meeting_scope: "internal",
      attendees: [],
      agenda_items: agenda,
      action_items: [],
    });
  },
};

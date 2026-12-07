import { supabase } from "@/integrations/supabase/client";
import { TicketHistory, TicketHistoryAction, TicketHistoryActorType } from "@/types/helpdesk";

export interface LogTicketHistoryInput {
  ticketId: string;
  accion: TicketHistoryAction;
  detalle?: string | null;
  campo?: string | null;
  valorAnterior?: string | null;
  valorNuevo?: string | null;
  commentId?: string | null;
  actorNombre?: string | null;
  actorTipo?: TicketHistoryActorType;
  metadata?: Record<string, unknown>;
}

function truncate(text: string | null | undefined, max = 200): string | null {
  if (text === null || text === undefined) return null;
  const t = String(text);
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export function excerpt(text: string | null | undefined, max = 140): string | null {
  if (!text) return null;
  const clean = String(text).replace(/\s+/g, " ").trim();
  return truncate(clean, max);
}

export const ticketHistoryService = {
  async log(input: LogTicketHistoryInput): Promise<void> {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      let actorNombre: string | null = input.actorNombre ?? null;
      if (!actorNombre && user) {
        const { data: profile } = (await supabase
          .from("profiles" as any)
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle()) as any;
        actorNombre =
          (profile?.full_name as string | undefined) ?? (user.email as string | undefined) ?? null;
      }

      await supabase.from("ticket_history" as any).insert({
        ticket_id: input.ticketId,
        user_id: user?.id ?? null,
        actor_nombre: actorNombre,
        actor_tipo: input.actorTipo ?? (user ? "usuario" : "sistema"),
        accion: input.accion,
        detalle: truncate(input.detalle, 500),
        campo: input.campo ?? null,
        valor_anterior: truncate(input.valorAnterior, 200),
        valor_nuevo: truncate(input.valorNuevo, 200),
        comment_id: input.commentId ?? null,
        metadata: input.metadata ?? {},
      });
    } catch (err) {
      // El historial nunca debe romper el flujo principal del ticket
      console.error("Error registrando historial del ticket:", err);
    }
  },

  async fetchHistory(ticketId: string): Promise<TicketHistory[]> {
    const { data, error } = await supabase
      .from("ticket_history" as any)
      .select(`
        *,
        profiles:user_id(full_name, username, avatar_url)
      `)
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return (data ?? []) as any as TicketHistory[];
  },

  /**
   * Resuelve id -> nombre legible para los responsables referenciados en el
   * historial (campo assigned_to). Los eventos guardan UUIDs en
   * valor_anterior/valor_nuevo; esto permite mostrar nombres incluso en filas
   * históricas cuyo `detalle` persistido contiene el id en crudo.
   * Nunca devuelve el UUID como etiqueta.
   */
  async fetchAssigneeNames(ids: string[]): Promise<Record<string, string>> {
    const uniqueIds = [...new Set((ids ?? []).filter(Boolean))];
    if (uniqueIds.length === 0) return {};
    const { data, error } = (await supabase
      .from("profiles" as any)
      .select("id, full_name, username")
      .in("id", uniqueIds)) as any;
    if (error) throw error;
    const byId: Record<string, string> = {};
    for (const p of (data ?? []) as any[]) {
      byId[p.id] = p.full_name || p.username || "Usuario";
    }
    return byId;
  },
};

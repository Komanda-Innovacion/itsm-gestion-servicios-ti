import { supabase } from "@/integrations/supabase/client";
import type { CustomerExperienceTimelineItem } from "@/types/customerExperience";

export const customerInteractionService = {
  /** Timeline cronológico de interacciones y análisis de un ticket (solo staff). */
  async fetchTicketTimeline(ticketId: string): Promise<CustomerExperienceTimelineItem[]> {
    const { data, error } = await supabase.rpc(
      "customer_experience_ticket_timeline" as never,
      { p_ticket_id: ticketId } as never,
    );
    if (error) throw error;
    return ((data ?? []) as unknown as CustomerExperienceTimelineItem[]).sort((a, b) => {
      return new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime();
    });
  },

  /** Último análisis guardado para una interacción concreta (evidencia). */
  async fetchLatestAnalysis(interactionId: string) {
    const { data, error } = await supabase
      .from("customer_sentiment_analyses" as never)
      .select("*")
      .eq("interaction_id", interactionId)
      .order("analyzed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as unknown as Record<string, unknown> | null;
  },
};

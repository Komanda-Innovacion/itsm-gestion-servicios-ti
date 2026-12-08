import { useQuery, UseQueryResult } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface SentimentAnalysis {
  id: string;
  ticket_id: string;
  source_type: "initial_description" | "comment";
  source_id: string | null;
  sentiment: "positive" | "neutral" | "negative" | "indeterminate";
  emotion: "frustration" | "anger" | "concern" | "dissatisfaction" | "urgency" | "calm" | "satisfaction" | "confusion" | "indeterminate";
  intensity: "low" | "medium" | "high" | "indeterminate";
  perceived_impact: "low" | "medium" | "high" | "critical" | "indeterminate";
  dissatisfaction_risk: "low" | "medium" | "high";
  confidence: number;
  summary: string;
  recommended_action: string;
  model: string;
  prompt_version: string;
  status: "pending" | "processing" | "completed" | "failed";
  error_message: string | null;
  analyzed_at: string;
  created_at: string;
  updated_at: string;
}

export const useTicketSentimentAnalysis = (
  ticketId: string,
  sourceType: "initial_description" | "comment",
  sourceId?: string,
): UseQueryResult<SentimentAnalysis | null, Error> => {
  return useQuery<SentimentAnalysis | null, Error>({
    queryKey: ["ticket-sentiment", ticketId, sourceType, sourceId],
    queryFn: async (): Promise<SentimentAnalysis | null> => {
      let query = (supabase as any)
        .from("ticket_sentiment_analysis")
        .select("*")
        .eq("ticket_id", ticketId)
        .eq("source_type", sourceType);
      if (sourceId) {
        query = query.eq("source_id", sourceId);
      } else {
        query = query.is("source_id", null);
      }
      const { data, error } = await query
        .order("analyzed_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as SentimentAnalysis | null;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
  });
};

import { useQuery, UseQueryResult } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type SentimentAnalysis = Tables<"ticket_sentiment_analysis">;

export interface SentimentDashboardData {
  total: number;
  negative: number;
  highRisk: number;
  averageConfidence: number;
  bySentiment: Array<{ name: string; value: number }>;
  trend: Array<{ date: string; averageScore: number; negative: number; total: number }>;
}

const SENTIMENT_SCORE: Record<SentimentAnalysis["sentiment"], number> = {
  positive: 1,
  neutral: 0,
  negative: -1,
  indeterminate: 0,
};

const SENTIMENT_LABEL: Record<SentimentAnalysis["sentiment"], string> = {
  positive: "Positivo",
  neutral: "Neutral",
  negative: "Negativo",
  indeterminate: "Indeterminado",
};

export const fetchTicketSentimentHistory = async (ticketId: string): Promise<SentimentAnalysis[]> => {
  const { data, error } = await supabase
    .from("ticket_sentiment_analysis")
    .select("*")
    .eq("ticket_id", ticketId)
    .eq("status", "completed")
    .order("analyzed_at", { ascending: true });
  if (error) throw error;
  return data;
};

export const fetchSentimentDashboardData = async (
  startDate: string,
  endDate: string,
): Promise<SentimentDashboardData> => {
  const { data, error } = await supabase
    .from("ticket_sentiment_analysis")
    .select("sentiment, dissatisfaction_risk, confidence, analyzed_at")
    .eq("status", "completed")
    .gte("analyzed_at", `${startDate}T00:00:00.000Z`)
    .lte("analyzed_at", `${endDate}T23:59:59.999Z`);
  if (error) throw error;

  const rows = data as Pick<
    SentimentAnalysis,
    "sentiment" | "dissatisfaction_risk" | "confidence" | "analyzed_at"
  >[];
  const sentimentCounts = new Map<SentimentAnalysis["sentiment"], number>();
  const trendMap = new Map<string, { score: number; negative: number; total: number }>();

  rows.forEach((row) => {
    sentimentCounts.set(row.sentiment, (sentimentCounts.get(row.sentiment) ?? 0) + 1);
    const date = row.analyzed_at.slice(0, 10);
    const current = trendMap.get(date) ?? { score: 0, negative: 0, total: 0 };
    current.score += SENTIMENT_SCORE[row.sentiment];
    current.negative += row.sentiment === "negative" ? 1 : 0;
    current.total += 1;
    trendMap.set(date, current);
  });

  return {
    total: rows.length,
    negative: rows.filter((row) => row.sentiment === "negative").length,
    highRisk: rows.filter((row) => row.dissatisfaction_risk === "high").length,
    averageConfidence: rows.length
      ? rows.reduce((sum, row) => sum + row.confidence, 0) / rows.length
      : 0,
    bySentiment: (["positive", "neutral", "negative", "indeterminate"] as const).map((sentiment) => ({
      name: SENTIMENT_LABEL[sentiment],
      value: sentimentCounts.get(sentiment) ?? 0,
    })),
    trend: [...trendMap.entries()]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([date, values]) => ({
        date,
        averageScore: values.total ? values.score / values.total : 0,
        negative: values.negative,
        total: values.total,
      })),
  };
};

export const useTicketSentimentAnalysis = (
  ticketId: string,
  sourceType: "initial_description" | "comment",
  sourceId?: string | null,
): UseQueryResult<SentimentAnalysis | null, Error> => {
  return useQuery<SentimentAnalysis | null, Error>({
    queryKey: ["ticket-sentiment", ticketId, sourceType, sourceId],
    queryFn: async (): Promise<SentimentAnalysis | null> => {
      let query = supabase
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
      return data;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
  });
};

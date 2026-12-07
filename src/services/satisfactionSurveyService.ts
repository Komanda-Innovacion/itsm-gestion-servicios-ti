import { supabase } from "@/integrations/supabase/client";

export interface SurveyStats {
  totalSurveys: number;
  averageRating: number;
  csatScore: number; // Percentage of 4-5 star ratings
  ratingDistribution: {
    rating: number;
    count: number;
  }[];
}

export interface SurveyDetail {
  id: string;
  ticketId: string;
  ticketNumber: string;
  ticketTitle: string;
  clientName: string;
  clientEmail: string;
  rating: number;
  feedback: string | null;
  createdAt: string;
}

export const satisfactionSurveyService = {
  async getSurveyStats(startDate?: string, endDate?: string): Promise<SurveyStats> {
    let query = supabase.from("ticket_satisfaction_surveys").select("rating, created_at");

    if (startDate) {
      query = query.gte("created_at", startDate);
    }
    if (endDate) {
      query = query.lte("created_at", `${endDate}T23:59:59.999Z`);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Error fetching survey stats:", error);
      return {
        totalSurveys: 0,
        averageRating: 0,
        csatScore: 0,
        ratingDistribution: [],
      };
    }

    if (!data || data.length === 0) {
      return {
        totalSurveys: 0,
        averageRating: 0,
        csatScore: 0,
        ratingDistribution: [],
      };
    }

    // Calculate average rating
    const totalRating = data.reduce((sum, survey) => sum + survey.rating, 0);
    const averageRating = totalRating / data.length;

    // Calculate CSAT (% of 4-5 star ratings)
    const satisfiedCount = data.filter((survey) => survey.rating >= 4).length;
    const csatScore = (satisfiedCount / data.length) * 100;

    // Calculate rating distribution
    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    data.forEach((survey) => {
      distribution[survey.rating]++;
    });

    const ratingDistribution = Object.entries(distribution).map(([rating, count]) => ({
      rating: parseInt(rating),
      count,
    }));

    return {
      totalSurveys: data.length,
      averageRating: Math.round(averageRating * 10) / 10,
      csatScore: Math.round(csatScore),
      ratingDistribution,
    };
  },

  async getSurveyByTicketId(ticketId: string) {
    const { data, error } = await supabase
      .from("ticket_satisfaction_surveys")
      .select("*")
      .eq("ticket_id", ticketId)
      .maybeSingle();

    if (error) {
      console.error("Error fetching survey:", error);
      return null;
    }

    return data;
  },

  async getSurveyDetails(startDate?: string, endDate?: string): Promise<SurveyDetail[]> {
    let query = supabase
      .from("ticket_satisfaction_surveys")
      .select(`
        id,
        rating,
        feedback,
        created_at,
        ticket_id,
        tickets!inner (
          ticket_number,
          title,
          client_id,
          helpdesk_clients (
            full_name,
            email
          )
        )
      `)
      .order("created_at", { ascending: false });

    if (startDate) {
      query = query.gte("created_at", startDate);
    }
    if (endDate) {
      query = query.lte("created_at", `${endDate}T23:59:59.999Z`);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Error fetching survey details:", error);
      return [];
    }

    if (!data) return [];

    return data.map((survey: any) => ({
      id: survey.id,
      ticketId: survey.ticket_id,
      ticketNumber: survey.tickets?.ticket_number || "N/A",
      ticketTitle: survey.tickets?.title || "Sin título",
      clientName: survey.tickets?.helpdesk_clients?.full_name || "Cliente desconocido",
      clientEmail: survey.tickets?.helpdesk_clients?.email || "",
      rating: survey.rating,
      feedback: survey.feedback,
      createdAt: survey.created_at,
    }));
  },
};

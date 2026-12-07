import { supabase } from "@/integrations/supabase/client";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

export interface Newsletter {
  id: string;
  title: string;
  subject: string;
  content: string;
  category_id?: string | null;
  author_id: string;
  status: "draft" | "scheduled" | "sending" | "sent";
  scheduled_at?: string | null;
  sent_at?: string | null;
  recipients_count: number;
  open_count: number;
  click_count: number;
  created_at: string;
  updated_at: string;
  ticket_categories?: {
    id: string;
    name: string;
    color: string;
  };
  profiles?: {
    full_name?: string;
    username?: string;
  };
}

export interface NewsletterRecipient {
  id: string;
  newsletter_id: string;
  client_id?: string | null;
  email: string;
  full_name?: string | null;
  status: "pending" | "sent" | "failed" | "bounced";
  tracking_id: string;
  sent_at?: string | null;
  opened_at?: string | null;
  open_count: number;
  clicked_at?: string | null;
  click_count: number;
  created_at: string;
}

export interface NewsletterFeedback {
  id: string;
  newsletter_id: string;
  recipient_id?: string | null;
  tracking_id: string;
  rating?: number | null;
  feedback?: string | null;
  ticket_avoided: boolean;
  was_helpful?: boolean | null;
  created_at: string;
}

export interface NewsletterStats {
  totalSent: number;
  totalOpened: number;
  openRate: number;
  feedbackCount: number;
  avgRating: number;
  ticketsAvoided: number;
  helpfulCount: number;
}

const NEWSLETTER_SELECT =
  "*, ticket_categories(id, name, color), profiles:author_id(full_name, username)";

export interface NewsletterOverview {
  total: number;
  draft: number;
  sent: number;
  totalRecipients: number;
  totalOpens: number;
}

export const newsletterService = {
  async fetchNewslettersPage(
    options: { search?: string; status?: string } = {},
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<Newsletter>> {
    const { page, pageSize, from, to } = normalizePagination(pagination);

    let query = supabase
      .from("newsletters" as any)
      .select(NEWSLETTER_SELECT, { count: "exact" });

    if (options.status && options.status !== "all") {
      query = query.eq("status", options.status);
    }
    if (options.search) {
      const term = `%${options.search.trim()}%`;
      query = query.or(`title.ilike.${term},subject.ilike.${term}`);
    }

    const { data, error, count } = await query
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw error;

    return buildPaginatedResult(
      (data ?? []) as unknown as Newsletter[],
      count ?? 0,
      page,
      pageSize,
    );
  },

  /** Resumen global para las tarjetas KPI (sin cargar el contenido de los newsletters). */
  async fetchNewsletterOverview(): Promise<NewsletterOverview> {
    const { data, error } = await supabase
      .from("newsletters" as any)
      .select("status, recipients_count, open_count");

    if (error) throw error;

    const rows = (data ?? []) as unknown as Pick<
      Newsletter,
      "status" | "recipients_count" | "open_count"
    >[];

    return {
      total: rows.length,
      draft: rows.filter((n) => n.status === "draft").length,
      sent: rows.filter((n) => n.status === "sent").length,
      totalRecipients: rows.reduce((sum, n) => sum + (n.recipients_count ?? 0), 0),
      totalOpens: rows.reduce((sum, n) => sum + (n.open_count ?? 0), 0),
    };
  },

  async fetchNewsletters() {
    const { data, error } = await supabase
      .from("newsletters" as any)
      .select(NEWSLETTER_SELECT)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data as any as Newsletter[];
  },

  async fetchNewsletterById(id: string) {
    const { data, error } = await supabase
      .from("newsletters" as any)
      .select("*, ticket_categories(id, name, color), profiles:author_id(full_name, username)")
      .eq("id", id)
      .single();

    if (error) throw error;
    return data as any as Newsletter;
  },

  async createNewsletter(newsletter: Partial<Newsletter>) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data, error } = await supabase
      .from("newsletters" as any)
      .insert({
        ...newsletter,
        author_id: user?.id,
        status: "draft",
      })
      .select()
      .single();

    if (error) throw error;
    return data as any as Newsletter;
  },

  async updateNewsletter(id: string, updates: Partial<Newsletter>) {
    const { data, error } = await supabase
      .from("newsletters" as any)
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data as any as Newsletter;
  },

  async deleteNewsletter(id: string) {
    const { error } = await supabase
      .from("newsletters" as any)
      .delete()
      .eq("id", id);

    if (error) throw error;
  },

  async addRecipients(
    newsletterId: string,
    recipients: Array<{ email: string; full_name?: string; client_id?: string }>,
  ) {
    const recipientsData = recipients.map((r) => ({
      newsletter_id: newsletterId,
      email: r.email,
      full_name: r.full_name,
      client_id: r.client_id,
      status: "pending",
    }));

    const { error } = await supabase.from("newsletter_recipients" as any).insert(recipientsData);

    if (error) throw error;
  },

  async fetchRecipients(newsletterId: string) {
    const { data, error } = await supabase
      .from("newsletter_recipients" as any)
      .select("*")
      .eq("newsletter_id", newsletterId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data as any as NewsletterRecipient[];
  },

  async removeRecipients(newsletterId: string) {
    const { error } = await supabase
      .from("newsletter_recipients" as any)
      .delete()
      .eq("newsletter_id", newsletterId);

    if (error) throw error;
  },

  async sendNewsletter(newsletterId: string) {
    const { data, error } = await supabase.functions.invoke("send-newsletter", {
      body: { newsletterId },
    });

    if (error) throw error;
    return data;
  },

  async fetchFeedback(newsletterId: string) {
    const { data, error } = await supabase
      .from("newsletter_feedback" as any)
      .select("*")
      .eq("newsletter_id", newsletterId)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return data as any as NewsletterFeedback[];
  },

  async getNewsletterStats(newsletterId: string): Promise<NewsletterStats> {
    const [newsletter, recipients, feedback] = await Promise.all([
      this.fetchNewsletterById(newsletterId),
      this.fetchRecipients(newsletterId),
      this.fetchFeedback(newsletterId),
    ]);

    const totalSent = recipients.filter((r) => r.status === "sent").length;
    const totalOpened = recipients.filter((r) => r.opened_at).length;
    const openRate = totalSent > 0 ? (totalOpened / totalSent) * 100 : 0;

    const ratingsWithValue = feedback.filter((f) => f.rating);
    const avgRating =
      ratingsWithValue.length > 0
        ? ratingsWithValue.reduce((sum, f) => sum + (f.rating || 0), 0) / ratingsWithValue.length
        : 0;

    const ticketsAvoided = feedback.filter((f) => f.ticket_avoided).length;
    const helpfulCount = feedback.filter((f) => f.was_helpful).length;

    return {
      totalSent,
      totalOpened,
      openRate,
      feedbackCount: feedback.length,
      avgRating,
      ticketsAvoided,
      helpfulCount,
    };
  },

  async getRelatedTicketsCount(categoryId: string, sentAt: string): Promise<number> {
    const { count, error } = await supabase
      .from("tickets")
      .select("*", { count: "exact", head: true })
      .eq("category_id", categoryId)
      .gte("created_at", sentAt);

    if (error) throw error;
    return count || 0;
  },

  async getTicketsBeforeSend(
    categoryId: string,
    sentAt: string,
    daysBefore: number = 7,
  ): Promise<number> {
    const startDate = new Date(sentAt);
    startDate.setDate(startDate.getDate() - daysBefore);

    const { count, error } = await supabase
      .from("tickets")
      .select("*", { count: "exact", head: true })
      .eq("category_id", categoryId)
      .gte("created_at", startDate.toISOString())
      .lt("created_at", sentAt);

    if (error) throw error;
    return count || 0;
  },

  async scheduleNewsletter(id: string, scheduledAt: Date) {
    const { data, error } = await supabase
      .from("newsletters" as any)
      .update({
        status: "scheduled",
        scheduled_at: scheduledAt.toISOString(),
      })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data as any as Newsletter;
  },

  async cancelSchedule(id: string) {
    const { data, error } = await supabase
      .from("newsletters" as any)
      .update({
        status: "draft",
        scheduled_at: null,
      })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data as any as Newsletter;
  },
};

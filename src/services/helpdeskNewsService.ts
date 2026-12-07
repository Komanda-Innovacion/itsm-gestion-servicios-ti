import { supabase } from "@/integrations/supabase/client";
import { HelpdeskNews } from "@/types/helpdesk";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

const NEWS_SELECT = "*, profiles(full_name, username), ticket_categories(id, name, color)";

const sendPushNotification = async (pushData: {
  userIds: string[];
  title: string;
  body: string;
}) => {
  try {
    await supabase.functions.invoke("send-push-notification", {
      body: pushData,
    });
  } catch (error) {
    console.error("Error sending push notification:", error);
  }
};

export const helpdeskNewsService = {
  async fetchNewsPage(
    options: { search?: string; categoryId?: string | null } = {},
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<HelpdeskNews>> {
    const { page, pageSize, from, to } = normalizePagination(pagination);

    let query = supabase
      .from("helpdesk_news" as any)
      .select(NEWS_SELECT, { count: "exact" });

    if (options.categoryId) query = query.eq("category_id", options.categoryId);
    if (options.search) {
      const term = `%${options.search.trim()}%`;
      query = query.or(`title.ilike.${term},content.ilike.${term}`);
    }

    const { data, error, count } = await query
      .order("published_at", { ascending: false })
      .range(from, to);

    if (error) throw error;

    return buildPaginatedResult(
      (data ?? []) as unknown as HelpdeskNews[],
      count ?? 0,
      page,
      pageSize,
    );
  },

  async fetchNews() {
    const { data, error } = await supabase
      .from("helpdesk_news" as any)
      .select("*, profiles(full_name, username), ticket_categories(id, name, color)")
      .order("published_at", { ascending: false });

    if (error) throw error;
    return data as any as HelpdeskNews[];
  },

  async fetchNewsById(newsId: string) {
    const { data, error } = await supabase
      .from("helpdesk_news" as any)
      .select("*, profiles(full_name, username), ticket_categories(id, name, color)")
      .eq("id", newsId)
      .single();

    if (error) throw error;
    return data as any as HelpdeskNews;
  },

  async createNews(newsData: Partial<HelpdeskNews>) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data, error } = await supabase
      .from("helpdesk_news" as any)
      .insert({
        ...newsData,
        author_id: user?.id,
      })
      .select()
      .single();

    if (error) throw error;

    // Send notifications to all admin users
    try {
      const { data: adminUsers } = await supabase
        .from("profiles")
        .select("id")
        .eq("role", "admin")
        .neq("id", user?.id); // Exclude the creator

      if (adminUsers && adminUsers.length > 0) {
        const adminIds = adminUsers.map((u) => u.id);

        await sendPushNotification({
          userIds: adminIds,
          title: "Nueva noticia publicada",
          body: `${newsData.title || "Nueva noticia"}`,
        });
      }
    } catch (notifError) {
      console.error("Error sending news notifications:", notifError);
    }

    return data as any as HelpdeskNews;
  },

  async updateNews(newsId: string, updates: Partial<HelpdeskNews>) {
    const { data, error } = await supabase
      .from("helpdesk_news" as any)
      .update(updates)
      .eq("id", newsId)
      .select()
      .single();

    if (error) throw error;
    return data as any as HelpdeskNews;
  },

  async deleteNews(newsId: string) {
    const { error } = await supabase
      .from("helpdesk_news" as any)
      .delete()
      .eq("id", newsId);

    if (error) throw error;
  },
};

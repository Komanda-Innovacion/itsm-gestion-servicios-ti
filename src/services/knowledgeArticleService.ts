import { supabase } from "@/integrations/supabase/client";
import { KnowledgeArticle } from "@/types/helpdesk";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

const KNOWLEDGE_SELECT =
  "*, ticket_categories(id, name, color), profiles!knowledge_articles_author_id_fkey(full_name, username), responsable:profiles!knowledge_articles_responsable_id_fkey(full_name, username)";

export const knowledgeArticleService = {
  async fetchArticlesPage(
    options: {
      publishedOnly?: boolean;
      status?: "all" | "published" | "draft";
      search?: string;
      categoryId?: string | null;
    } = {},
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<KnowledgeArticle>> {
    const { page, pageSize, from, to } = normalizePagination(pagination);

    let query = supabase
      .from("knowledge_articles" as any)
      .select(KNOWLEDGE_SELECT, { count: "exact" });

    if (options.publishedOnly) {
      query = query.eq("published", true);
    } else if (options.status === "published") {
      query = query.eq("published", true);
    } else if (options.status === "draft") {
      query = query.eq("published", false);
    }
    if (options.categoryId) query = query.eq("category_id", options.categoryId);
    if (options.search) {
      const term = `%${options.search.trim()}%`;
      query = query.or(`title.ilike.${term},content.ilike.${term}`);
    }

    const { data, error, count } = await query
      .order(options.search ? "views" : "created_at", { ascending: !options.search })
      .range(from, to);

    if (error) throw error;

    return buildPaginatedResult(
      (data ?? []) as unknown as KnowledgeArticle[],
      count ?? 0,
      page,
      pageSize,
    );
  },

  /** Resumen global para las tarjetas KPI sin cargar el contenido completo de los artículos. */
  async fetchArticlesOverview(
    options: { publishedOnly?: boolean } = {},
  ): Promise<{ total: number; published: number; totalViews: number }> {
    let query = supabase.from("knowledge_articles" as any).select("published, views");

    if (options.publishedOnly) query = query.eq("published", true);

    const { data, error } = await query;
    if (error) throw error;

    const rows = (data ?? []) as unknown as { published: boolean; views: number | null }[];

    return {
      total: rows.length,
      published: rows.filter((a) => a.published).length,
      totalViews: rows.reduce((sum, a) => sum + (a.views ?? 0), 0),
    };
  },

  async fetchArticles(publishedOnly: boolean = false) {    let query = supabase
      .from("knowledge_articles" as any)
      .select(
        "*, ticket_categories(id, name, color), profiles!knowledge_articles_author_id_fkey(full_name, username), responsable:profiles!knowledge_articles_responsable_id_fkey(full_name, username)",
      )
      .order("created_at", { ascending: false });

    if (publishedOnly) {
      query = query.eq("published", true);
    }

    const { data, error } = await query;

    if (error) throw error;
    return data as any as KnowledgeArticle[];
  },

  async fetchArticleById(articleId: string) {
    const { data, error } = await supabase
      .from("knowledge_articles" as any)
      .select(
        "*, ticket_categories(id, name, color), profiles!knowledge_articles_author_id_fkey(full_name, username), responsable:profiles!knowledge_articles_responsable_id_fkey(full_name, username)",
      )
      .eq("id", articleId)
      .single();

    if (error) throw error;

    return data as any as KnowledgeArticle;
  },

  async incrementViews(articleId: string): Promise<number> {
    // Primero obtener el valor actual
    const { data: current, error: fetchError } = await supabase
      .from("knowledge_articles" as any)
      .select("views")
      .eq("id", articleId)
      .single();

    if (fetchError) throw fetchError;

    const newViews = ((current as any)?.views || 0) + 1;

    // Actualizar con el nuevo valor
    const { error: updateError } = await supabase
      .from("knowledge_articles" as any)
      .update({ views: newViews })
      .eq("id", articleId);

    if (updateError) throw updateError;

    return newViews;
  },

  async searchArticles(searchTerm: string) {
    const { data, error } = await supabase
      .from("knowledge_articles" as any)
      .select(
        "*, ticket_categories(id, name, color), profiles!knowledge_articles_author_id_fkey(full_name, username), responsable:profiles!knowledge_articles_responsable_id_fkey(full_name, username)",
      )
      .or(`title.ilike.%${searchTerm}%,content.ilike.%${searchTerm}%`)
      .eq("published", true)
      .order("views", { ascending: false });

    if (error) throw error;
    return data as any as KnowledgeArticle[];
  },

  async createArticle(articleData: Partial<KnowledgeArticle>) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Tras la migración del portal, `published` es un flag derivado de `estado`
    // (trigger knowledge_articles_estado_sync). Se envía `estado` explícito
    // para que crear con published=true quede como 'publicado'.
    const estado = articleData.estado ?? (articleData.published ? "publicado" : "borrador");

    const { data, error } = await supabase
      .from("knowledge_articles" as any)
      .insert({
        ...articleData,
        estado,
        published: estado === "publicado",
        author_id: user?.id,
      })
      .select()
      .single();

    if (error) throw error;
    return data as any as KnowledgeArticle;
  },

  async updateArticle(articleId: string, updates: Partial<KnowledgeArticle>) {
    // Si el flujo anterior solo envía `published`, se traduce a `estado`:
    // publicar → 'publicado', despublicar → 'borrador'.
    let estado = updates.estado;
    if (estado === undefined && updates.published !== undefined) {
      estado = updates.published ? "publicado" : "borrador";
    }

    const { data, error } = await supabase
      .from("knowledge_articles" as any)
      .update(
        estado !== undefined ? { ...updates, estado, published: estado === "publicado" } : updates,
      )
      .eq("id", articleId)
      .select()
      .single();

    if (error) throw error;
    return data as any as KnowledgeArticle;
  },

  async deleteArticle(articleId: string) {
    const { error } = await supabase
      .from("knowledge_articles" as any)
      .delete()
      .eq("id", articleId);

    if (error) throw error;
  },
};

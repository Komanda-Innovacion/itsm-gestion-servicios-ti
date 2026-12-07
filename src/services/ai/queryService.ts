import { supabase } from "@/integrations/supabase/client";
import type { KnowledgeQuery, KnowledgeDashboardStats } from "@/types/ai-assistant";

export const queryService = {
  async fetchHistory(limit: number = 50): Promise<KnowledgeQuery[]> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const { data, error } = await supabase
      .from("knowledge_queries")
      .select("*")
      .eq("usuario_id", user.id)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data as KnowledgeQuery[];
  },

  async fetchDashboardStats(): Promise<KnowledgeDashboardStats> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const [docCount, queryCount, successCount, noAnswerCount, topCats, topQueries, topCreadores] =
      await Promise.all([
        supabase
          .from("knowledge_documents")
          .select("*", { count: "exact", head: true })
          .eq("estado", "activo"),
        supabase.from("knowledge_queries").select("*", { count: "exact", head: true }),
        supabase
          .from("knowledge_queries")
          .select("*", { count: "exact", head: true })
          .eq("fue_exitosa", true),
        supabase
          .from("knowledge_queries")
          .select("*", { count: "exact", head: true })
          .eq("fue_exitosa", false),
        supabase
          .from("knowledge_documents")
          .select(`
        id, knowledge_categories!inner(nombre)
      `)
          .eq("estado", "activo"),
        supabase
          .from("knowledge_queries")
          .select("pregunta")
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("knowledge_documents")
          .select(`
        creado_por,
        profiles!inner(full_name)
      `)
          .eq("estado", "activo"),
      ]);

    const categoryCount: Record<string, number> = {};
    (topCats.data || []).forEach((d: any) => {
      const name = d.knowledge_categories?.nombre || "Sin categoría";
      categoryCount[name] = (categoryCount[name] || 0) + 1;
    });

    const preguntaCount: Record<string, number> = {};
    (topQueries.data || []).forEach((q: any) => {
      const p = q.pregunta?.substring(0, 100) || "Sin pregunta";
      preguntaCount[p] = (preguntaCount[p] || 0) + 1;
    });

    const creatorCount: Record<string, number> = {};
    (topCreadores.data || []).forEach((d: any) => {
      const name = d.profiles?.full_name || "Desconocido";
      creatorCount[name] = (creatorCount[name] || 0) + 1;
    });

    return {
      total_documentos: docCount.count || 0,
      total_articulos: 0,
      total_tickets_convertidos: 0,
      consultas_realizadas: queryCount.count || 0,
      consultas_exitosas: successCount.count || 0,
      consultas_sin_respuesta: noAnswerCount.count || 0,
      top_categorias: Object.entries(categoryCount)
        .map(([nombre, total]) => ({ nombre, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
      top_preguntas: Object.entries(preguntaCount)
        .map(([pregunta, total]) => ({ pregunta, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
      top_creadores: Object.entries(creatorCount)
        .map(([nombre, total]) => ({ nombre, total }))
        .sort((a, b) => b.total - a.total)
        .slice(0, 10),
    };
  },
};

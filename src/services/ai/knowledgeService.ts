import { supabase } from "@/integrations/supabase/client";
import type {
  KnowledgeDocument,
  KnowledgeCategory,
  KnowledgeTag,
  KnowledgeSource,
  KnowledgeDocumentType,
  KnowledgeDocumentStatus,
} from "@/types/ai-assistant";
import { embeddingService } from "./embeddingService";

export const knowledgeService = {
  // Documentos
  async fetchDocuments(params?: {
    tipo?: KnowledgeDocumentType;
    estado?: KnowledgeDocumentStatus;
    categoria_id?: string;
    search?: string;
  }): Promise<KnowledgeDocument[]> {
    let query = supabase
      .from("knowledge_documents")
      .select(
        "*, knowledge_categories(id, nombre, color), knowledge_sources(id, nombre), profiles(full_name, username)",
      )
      .order("created_at", { ascending: false });

    if (params?.tipo) query = query.eq("tipo", params.tipo);
    if (params?.estado) query = query.eq("estado", params.estado);
    if (params?.categoria_id) query = query.eq("categoria_id", params.categoria_id);
    if (params?.search) {
      query = query.or(`titulo.ilike.%${params.search}%,descripcion.ilike.%${params.search}%`);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data as unknown as KnowledgeDocument[];
  },

  async fetchDocumentById(id: string): Promise<KnowledgeDocument> {
    const { data, error } = await supabase
      .from("knowledge_documents")
      .select(
        "*, knowledge_categories(id, nombre, color), knowledge_sources(id, nombre), profiles(full_name, username)",
      )
      .eq("id", id)
      .single();
    if (error) throw error;
    return data as unknown as KnowledgeDocument;
  },

  async createDocument(doc: Partial<KnowledgeDocument>): Promise<KnowledgeDocument> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("knowledge_documents")
      .insert({ ...doc, creado_por: user?.id } as any)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as KnowledgeDocument;
  },

  async updateDocument(
    id: string,
    updates: Partial<KnowledgeDocument>,
  ): Promise<KnowledgeDocument> {
    const { data, error } = await supabase
      .from("knowledge_documents")
      .update(updates as any)
      .eq("id", id)
      .select()
      .single();
    if (error) throw error;
    return data as unknown as KnowledgeDocument;
  },

  async deleteDocument(id: string): Promise<void> {
    const { error } = await supabase.from("knowledge_documents").delete().eq("id", id);
    if (error) throw error;
  },

  async indexDocument(documentId: string): Promise<void> {
    const doc = await this.fetchDocumentById(documentId);
    if (!doc.contenido_texto) throw new Error("Documento sin contenido");

    await supabase.from("knowledge_chunks").delete().eq("document_id", documentId);

    const chunks = await embeddingService.chunkAndEmbed(doc.contenido_texto, documentId);

    if (chunks.length === 0) return;

    const { error } = await supabase.from("knowledge_chunks").insert(
      chunks.map((c) => ({
        document_id: documentId,
        contenido: c.contenido,
        embedding: c.embedding,
        orden: c.orden,
      })),
    );

    if (error) throw error;
  },

  async reindexDocument(documentId: string): Promise<void> {
    await this.indexDocument(documentId);
  },

  async reindexAll(): Promise<number> {
    const docs = await supabase
      .from("knowledge_documents")
      .select("id, contenido_texto")
      .eq("estado", "activo")
      .not("contenido_texto", "is", null);

    if (docs.error) throw docs.error;
    const documents = docs.data || [];
    let count = 0;

    for (const doc of documents) {
      try {
        await this.indexDocument(doc.id);
        count++;
      } catch (e) {
        console.error(`Error indexing document ${doc.id}:`, e);
      }
    }

    return count;
  },

  async getDocumentChunks(documentId: string) {
    const { data, error } = await supabase
      .from("knowledge_chunks")
      .select("*")
      .eq("document_id", documentId)
      .order("orden");
    if (error) throw error;
    return data;
  },

  // Categorías
  async fetchCategories(): Promise<KnowledgeCategory[]> {
    const { data, error } = await supabase.from("knowledge_categories").select("*").order("nombre");
    if (error) throw error;
    return data as KnowledgeCategory[];
  },

  async createCategory(cat: Partial<KnowledgeCategory>): Promise<KnowledgeCategory> {
    const { data, error } = await supabase
      .from("knowledge_categories")
      .insert(cat as any)
      .select()
      .single();
    if (error) throw error;
    return data as KnowledgeCategory;
  },

  async updateCategory(id: string, updates: Partial<KnowledgeCategory>): Promise<void> {
    const { error } = await supabase
      .from("knowledge_categories")
      .update(updates as any)
      .eq("id", id);
    if (error) throw error;
  },

  async deleteCategory(id: string): Promise<void> {
    const { error } = await supabase.from("knowledge_categories").delete().eq("id", id);
    if (error) throw error;
  },

  // Tags
  async fetchTags(): Promise<KnowledgeTag[]> {
    const { data, error } = await supabase.from("knowledge_tags").select("*").order("nombre");
    if (error) throw error;
    return data as KnowledgeTag[];
  },

  async createTag(nombre: string): Promise<KnowledgeTag> {
    const { data, error } = await supabase
      .from("knowledge_tags")
      .insert({ nombre })
      .select()
      .single();
    if (error) throw error;
    return data as KnowledgeTag;
  },

  async deleteTag(id: string): Promise<void> {
    const { error } = await supabase.from("knowledge_tags").delete().eq("id", id);
    if (error) throw error;
  },

  // Fuentes
  async fetchSources(): Promise<KnowledgeSource[]> {
    const { data, error } = await supabase.from("knowledge_sources").select("*").order("nombre");
    if (error) throw error;
    return data as KnowledgeSource[];
  },
};

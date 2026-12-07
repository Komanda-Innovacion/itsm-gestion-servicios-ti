export interface KnowledgeCategory {
  id: string;
  nombre: string;
  descripcion?: string;
  color: string;
  icono?: string;
  activo: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface KnowledgeTag {
  id: string;
  nombre: string;
  created_at?: string;
}

export interface KnowledgeSource {
  id: string;
  nombre: string;
  descripcion?: string;
  created_at?: string;
}

export interface KnowledgeDocument {
  id: string;
  titulo: string;
  descripcion?: string;
  categoria_id?: string;
  tipo: string;
  fuente_id?: string;
  archivo_url?: string;
  archivo_nombre?: string;
  archivo_tipo?: string;
  archivo_tamano?: number;
  contenido_texto?: string;
  estado: string;
  ticket_id?: string;
  knowledge_article_id?: string;
  etiquetas: string[];
  creado_por?: string;
  metadata: Record<string, unknown>;
  fecha_publicacion?: string;
  created_at?: string;
  updated_at?: string;
  knowledge_categories?: KnowledgeCategory;
  knowledge_sources?: KnowledgeSource;
  profiles?: {
    full_name?: string;
    username?: string;
  };
}

export interface KnowledgeChunk {
  id: string;
  document_id: string;
  contenido: string;
  embedding?: number[];
  orden: number;
  created_at?: string;
}

export interface KnowledgeFeedback {
  id: string;
  query_id?: string;
  usuario_id?: string;
  respuesta_id?: string;
  fue_util: boolean;
  comentario?: string;
  created_at?: string;
}

export interface KnowledgeQuery {
  id: string;
  pregunta: string;
  respuesta?: string;
  fragmentos_utilizados: number;
  documentos_utilizados: string[];
  confianza_promedio: number;
  modelo_utilizado?: string;
  tokens_utilizados: number;
  tiempo_procesamiento_ms: number;
  fue_exitosa: boolean;
  usuario_id?: string;
  created_at?: string;
}

export interface KnowledgeConfig {
  clave: string;
  valor: string;
  tipo: string;
  descripcion?: string;
}

export interface AIChatRequest {
  question: string;
  userId?: string;
}

export interface AIChatResponse {
  respuesta: string;
  confianza: number;
  fragmentos: AISearchResult[];
  modelo: string;
  tokens_usados: number;
  tiempo_ms: number;
  hay_contexto: boolean;
}

export interface AISearchResult {
  chunk_id: string;
  document_id: string;
  contenido: string;
  similitud: number;
  documento_titulo: string;
  documento_tipo: string;
  categoria: string;
  etiquetas: string[];
}

export interface AIEmbeddingResponse {
  embedding: number[];
  model: string;
  dimensions: number;
}

export interface KnowledgeDashboardStats {
  total_documentos: number;
  total_articulos: number;
  total_tickets_convertidos: number;
  consultas_realizadas: number;
  consultas_exitosas: number;
  consultas_sin_respuesta: number;
  top_categorias: { nombre: string; total: number }[];
  top_preguntas: { pregunta: string; total: number }[];
  top_creadores: { nombre: string; total: number }[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  confianza?: number;
  fragmentos?: AISearchResult[];
  modelo?: string;
  hay_contexto?: boolean;
}

export interface ChatConversation {
  id: string;
  titulo: string;
  mensajes: ChatMessage[];
  created_at: string;
  updated_at: string;
}

export type KnowledgeDocumentType =
  | "articulo"
  | "ticket"
  | "documento"
  | "noticia"
  | "configuracion";

export type KnowledgeDocumentStatus = "activo" | "inactivo" | "archivado";

export const KNOWLEDGE_DOCUMENT_TYPES: Record<KnowledgeDocumentType, string> = {
  articulo: "Artículo de Conocimiento",
  ticket: "Ticket Convertido",
  documento: "Documento Subido",
  noticia: "Noticia Técnica",
  configuracion: "Configuración Técnica",
};

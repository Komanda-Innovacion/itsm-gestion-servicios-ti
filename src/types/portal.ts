import type { KnowledgeArticle, Ticket } from "./helpdesk";

export type PortalContactRole = "operator" | "manager" | "corporate" | "billing_approver";

export interface PortalBranch {
  id: string;
  name: string;
}

/** Identidad de portal: contacto B2B (contacts) con respaldo legacy helpdesk_clients. */
export interface PortalIdentity {
  /** Id legacy de helpdesk_clients (o id del contacto si solo existe en contacts). */
  clientId: string;
  contactId: string;
  fullName: string;
  email: string;
  role: PortalContactRole;
  accountId: string | null;
  accountName: string | null;
  businessUnitId: string | null;
  businessUnitName: string | null;
  branches: PortalBranch[];
  allBranchesAccess: boolean;
  isLegacyClient: boolean;
}

/** Ticket del portal con joins de solicitante y sucursal. */
export type PortalTicketItem = Ticket;

export interface PortalBranchBreakdown {
  branchId: string | null;
  branchName: string;
  open: number;
  waiting: number;
  resolved: number;
}

export interface PortalTicketStats {
  open: number;
  waiting: number;
  resolvedInPeriod: number;
  avgAttentionHours: number | null;
  byBranch: PortalBranchBreakdown[];
}

/** Estado del ciclo de vida de un artículo de conocimiento. */
export type ArticleEstado = "borrador" | "en_revision" | "publicado" | "archivado";

/** Artículo visible en el Centro de Ayuda del portal (publicado y público). */
export interface PortalArticle extends KnowledgeArticle {
  estado?: ArticleEstado;
  es_publico?: boolean;
  fecha_publicacion?: string | null;
  ultima_revision?: string | null;
}

export interface ArticleFeedback {
  id: string;
  article_id: string;
  user_id: string;
  util: boolean;
  created_at?: string;
}

/** Desenlace de una conversación con el asistente del portal. */
export type ChatSessionEstado = "activa" | "resuelta" | "escalada" | "abandonada";

export interface PortalChatSession {
  id: string;
  user_id: string;
  estado: ChatSessionEstado;
  resolucion_confirmada: boolean;
  tema: string | null;
  ticket_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatSource {
  chunk_id?: string;
  document_id?: string;
  contenido?: string;
  similitud?: number;
  documento_titulo: string;
  documento_tipo?: string;
  fuente?: string;
  ticket_estado?: string;
}

export interface PortalChatMessage {
  id: string;
  session_id: string;
  role: "user" | "assistant";
  contenido: string;
  fuentes: ChatSource[] | null;
  modelo: string | null;
  tokens_utilizados: number | null;
  confianza: number | null;
  created_at: string;
}

/** Respuesta del edge function ai-portal-chat. */
export interface PortalChatResponse {
  session_id: string;
  messages: PortalChatMessage[];
  error?: string;
}

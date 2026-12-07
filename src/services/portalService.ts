import { supabase } from "@/integrations/supabase/client";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
import type { PortalIdentity, PortalArticle } from "@/types/portal";
import type { Ticket, TicketComment } from "@/types/helpdesk";

const TICKET_LIST_FIELDS = `
  id, ticket_number, title, status, priority, category_id, client_id,
  assigned_to, created_by, created_at, updated_at, closed_at, asset_id,
  ticket_categories(id, name, color),
  assets:asset_id(id, serial_number, brand, model, description, equipment_types(name))
`;

const TICKET_DETAIL_FIELDS = `
  id, ticket_number, title, description, description_html, status, priority,
  category_id, client_id, asset_id, assigned_to, created_by, created_at,
  updated_at, closed_at, sender_email, sender_name,
  ticket_categories(id, name, color, description, requires_asset),
  assets:asset_id(id, serial_number, brand, model, description, equipment_types(name))
`;

export interface MisSolicitudeItem extends Ticket {
  is_pending_user_action?: boolean;
  last_visible_comment?: string | null;
}

export const portalService = {
  /** Identidad del portal del usuario autenticado (null si no es cliente registrado). */
  async fetchIdentity(): Promise<PortalIdentity | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) return null;

    const clientId = (await supabase.rpc("portal_client_id").single()).data as string | null;
    if (!clientId) return null;

    const { data, error } = await supabase
      .from("helpdesk_clients")
      .select("id, full_name, email, business_unit_id, business_units(name)")
      .eq("id", clientId)
      .single();

    if (error || !data) return null;

    return {
      clientId: data.id,
      fullName: data.full_name ?? user.email,
      email: data.email ?? user.email,
      businessUnitId: data.business_unit_id ?? null,
      businessUnitName: (data as any).business_units?.name ?? null,
    };
  },

  /** ¿El usuario puede ver este ticket? RPC SECURITY DEFINER del portal. */
  async canViewTicket(ticketId: string): Promise<boolean> {
    const { data } = await supabase.rpc("portal_can_view_ticket", {
      p_ticket_id: ticketId,
    });
    return Boolean(data);
  },

  /** Tickets del cliente autenticado (Mis solicitudes). RLS garantiza el aislamiento. */
  async fetchMyTicketsPage(
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<MisSolicitudeItem>> {
    const { page, pageSize, from, to } = normalizePagination(pagination);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    let query = supabase
      .from("tickets")
      .select(TICKET_LIST_FIELDS, { count: "exact" })
      .order("updated_at", { ascending: false })
      .range(from, to);

    const clientId = user ? await supabase.rpc("portal_client_id").then((r) => r.data) : null;

    if (clientId) {
      query = query.or(`client_id.eq.${clientId},sender_email.eq.${user!.email}`);
    } else {
      query = query.eq("sender_email", user?.email ?? "-");
    }

    const { data, error, count } = await query;
    if (error) throw error;
    return buildPaginatedResult(
      (data ?? []) as unknown as MisSolicitudeItem,
      count ?? 0,
      page,
      pageSize,
    );
  },

  /** Versión simplificada (sin paginación) para compatibilidad. */
  async fetchMyTickets(): Promise<MisSolicitudeItem[]> {
    const page = await this.fetchMyTicketsPage({ page: 1, pageSize: 1000 });
    return page.data;
  },

  /** Detalle de un ticket del portal (lanza si no es del usuario). */
  async fetchTicket(ticketId: string): Promise<Ticket> {
    const allowed = await this.canViewTicket(ticketId);
    if (!allowed) throw new Error("No tienes acceso a esta solicitud");

    const { data, error } = await supabase
      .from("tickets")
      .select(TICKET_DETAIL_FIELDS)
      .eq("id", ticketId)
      .single();
    if (error) throw error;
    return data as unknown as Ticket;
  },

  /** Última respuesta visible del técnico por ticket (indicador de actividad). */
  async fetchLastComments(ticketIds: string[]): Promise<Record<string, TicketComment>> {
    if (ticketIds.length === 0) return {};
    const { data, error } = await supabase
      .from("ticket_comments")
      .select("id, ticket_id, comment, created_at, user_id")
      .in("ticket_id", ticketIds)
      .order("created_at", { ascending: false })
      .limit(ticketIds.length * 4);

    if (error || !data) return {};

    const byTicket: Record<string, TicketComment> = {};
    for (const raw of data as unknown as (TicketComment & { comment: string })[]) {
      if (!byTicket[raw.ticket_id]) byTicket[raw.ticket_id] = raw;
    }
    return byTicket;
  },

  /** Artículos publicados y autorizados para el portal (Centro de Ayuda). */
  async fetchPublicArticles(search?: string, categoryId?: string): Promise<PortalArticle[]> {
    let query = supabase
      .from("knowledge_articles")
      .select(
        "id, title, content, category_id, author_id, views, tags, published, estado, es_publico, fecha_publicacion, ultima_revision, ticket_categories(id, name, color), profiles:author_id(full_name, username), ticket_id, converted_from_ticket, created_at, updated_at",
      )
      .eq("estado", "publicado")
      .eq("es_publico", true)
      .order("updated_at", { ascending: false });

    if (search) {
      query = query.or(`title.ilike.%${search}%,content.ilike.%${search}%`);
    }
    if (categoryId) {
      query = query.eq("category_id", categoryId);
    }

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as unknown as PortalArticle[];
  },

  /** Registra la vista de un artículo (solo si el usuario puede verlo; RPC). */
  async registerArticleView(articleId: string): Promise<void> {
    await supabase.rpc("portal_article_view", { p_article_id: articleId });
  },

  /** Registra (o actualiza) la valoración útil / no útil de un artículo. */
  async submitArticleFeedback(articleId: string, util: boolean): Promise<void> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("No autenticado");

    const { error } = await supabase.from("article_feedback").upsert(
      {
        article_id: articleId,
        user_id: user.id,
        util,
      },
      { onConflict: "article_id,user_id" },
    );
    if (error) throw error;
  },
};

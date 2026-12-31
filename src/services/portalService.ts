import { supabase } from "@/integrations/supabase/client";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";
import type {
  PortalArticle,
  PortalBranch,
  PortalContactRole,
  PortalIdentity,
  PortalTicketItem,
} from "@/types/portal";
import type { Ticket, TicketComment } from "@/types/helpdesk";

const TICKET_LIST_FIELDS = `
  id, ticket_number, title, status, priority, category_id, client_id,
  contact_id, branch_id, assigned_to, created_by, created_at, updated_at, closed_at, asset_id,
  sender_email, sender_name,
  ticket_categories(id, name, color),
  contacts:contact_id(id, full_name, email),
  branches:branch_id(id, name),
  profiles:created_by(full_name, username),
  assets:asset_id(id, serial_number, brand, model, description, equipment_types(name))
`;

const TICKET_DETAIL_FIELDS = `
  id, ticket_number, title, description, description_html, status, priority,
  category_id, client_id, contact_id, branch_id, asset_id, assigned_to, created_by,
  created_at, updated_at, closed_at, sender_email, sender_name,
  ticket_categories(id, name, color, description, requires_asset),
  contacts:contact_id(id, full_name, email),
  branches:branch_id(id, name),
  profiles:created_by(full_name, username),
  assets:asset_id(id, serial_number, brand, model, description, equipment_types(name))
`;

export interface MisSolicitudeItem extends PortalTicketItem {
  is_pending_user_action?: boolean;
  last_visible_comment?: string | null;
}

export interface CreatePortalTicketInput {
  title: string;
  description: string;
  categoryId?: string;
  branchId?: string;
  files?: File[];
  isTestRequest?: boolean;
}

export interface CreatedPortalTicket {
  id: string;
  ticket_number: string;
  title: string;
  priority: string;
  status: string;
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function normalizeBranches(rows: unknown): PortalBranch[] {
  if (!Array.isArray(rows)) return [];
  const branches: PortalBranch[] = [];
  const seen = new Set<string>();
  for (const row of rows as Array<{
    branch_id?: string | null;
    branches?: { id?: string | null; name?: string | null } | { id?: string | null; name?: string | null }[] | null;
  }>) {
    const branch = firstRelation(row.branches);
    const id = branch?.id ?? row.branch_id ?? null;
    const name = branch?.name ?? "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    branches.push({ id, name: name || "Sucursal" });
  }
  return branches.sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export const portalService = {
  /**
   * Identidad del portal del usuario autenticado.
   * Resuelve primero el contacto B2B (contacts) por correo y conserva el
   * respaldo legacy helpdesk_clients. Devuelve null si no es cliente.
   */
  async fetchIdentity(): Promise<PortalIdentity | null> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    const email = user?.email?.trim();
    if (!email) return null;

    const [legacyRes, contactRes] = await Promise.all([
      supabase
        .from("helpdesk_clients")
        .select("id, full_name, email, business_unit_id, business_units(name)")
        .eq("email", email)
        .maybeSingle(),
      supabase
        .from("contacts")
        .select(
          `
          id, account_id, full_name, email, role, all_branches_access, updated_at,
          accounts(commercial_name),
          contact_branches(branch_id, branches(id, name))
        `,
        )
        .ilike("email", email)
        .eq("is_active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const legacy = legacyRes.data as
      | {
          id: string;
          full_name: string | null;
          email: string | null;
          business_unit_id: string | null;
          business_units?: { name?: string | null } | { name?: string | null }[] | null;
        }
      | null;

    const contact = contactRes.data as
      | {
          id: string;
          account_id: string;
          full_name: string | null;
          email: string | null;
          role: PortalContactRole;
          all_branches_access: boolean;
          accounts?: { commercial_name?: string | null } | { commercial_name?: string | null }[] | null;
          contact_branches?: unknown;
        }
      | null;

    if (!contact && !legacy) return null;

    const role: PortalContactRole = contact?.role ?? "operator";
    const branchMap = new Map<string, string>();

    for (const branch of normalizeBranches(contact?.contact_branches)) {
      branchMap.set(branch.id, branch.name);
    }

    let accountName = firstRelation(contact?.accounts)?.commercial_name ?? null;

    if (contact && (role === "corporate" || contact.all_branches_access)) {
      const { data: accountBranches } = await supabase
        .from("branches")
        .select("id, name")
        .eq("account_id", contact.account_id)
        .order("name");
      if (role === "corporate") branchMap.clear();
      for (const branch of (accountBranches ?? []) as Array<{ id: string; name: string | null }>) {
        if (!branch.id) continue;
        branchMap.set(branch.id, branch.name || "Sucursal");
      }
      if (!accountName) {
        const { data: account } = await supabase
          .from("accounts")
          .select("commercial_name")
          .eq("id", contact.account_id)
          .maybeSingle();
        accountName = (account as { commercial_name?: string | null } | null)?.commercial_name ?? null;
      }
    }

    const legacyBranchName = firstRelation(legacy?.business_units)?.name ?? null;
    if (legacy?.business_unit_id && branchMap.size === 0) {
      branchMap.set(legacy.business_unit_id, legacyBranchName || "Sucursal");
    }

    const branches: PortalBranch[] = Array.from(branchMap.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));

    const preferredBranchId =
      legacy?.business_unit_id && branchMap.has(legacy.business_unit_id)
        ? legacy.business_unit_id
        : (branches[0]?.id ?? legacy?.business_unit_id ?? null);
    const preferredBranchName =
      (preferredBranchId ? branchMap.get(preferredBranchId) : null) ?? legacyBranchName ?? null;

    return {
      clientId: legacy?.id ?? contact?.id ?? "",
      contactId: contact?.id ?? legacy?.id ?? "",
      fullName: contact?.full_name ?? legacy?.full_name ?? email,
      email: contact?.email ?? legacy?.email ?? email,
      role,
      accountId: contact?.account_id ?? null,
      accountName,
      businessUnitId: preferredBranchId,
      businessUnitName: preferredBranchName,
      branches,
      allBranchesAccess: Boolean(contact?.all_branches_access),
      isLegacyClient: !contact && Boolean(legacy),
    };
  },

  /** ¿El usuario puede ver este ticket? RPC SECURITY DEFINER del portal. */
  async canViewTicket(ticketId: string): Promise<boolean> {
    const { data } = await supabase.rpc("portal_can_view_ticket", {
      p_ticket_id: ticketId,
    });
    return Boolean(data);
  },

  /**
   * Tickets visibles para el usuario según su rol y sucursal.
   * La RLS del portal aplica el alcance (propios/sucursal/cuenta/staff).
   */
  async fetchMyTicketsPage(
    pagination: PaginationParams = {},
  ): Promise<PaginatedResult<MisSolicitudeItem>> {
    const { page, pageSize, from, to } = normalizePagination(pagination);

    const { data, error, count } = await supabase
      .from("tickets")
      .select(TICKET_LIST_FIELDS, { count: "exact" })
      .order("updated_at", { ascending: false })
      .range(from, to);

    if (error) throw error;
    return buildPaginatedResult(
      (data ?? []) as unknown as MisSolicitudeItem[],
      count ?? 0,
      page,
      pageSize,
    );
  },

  /** Listado completo (hasta 500) para KPIs, tabs y filtros del inicio. */
  async fetchPortalTickets(limit = 500): Promise<PortalTicketItem[]> {
    const { data, error } = await supabase
      .from("tickets")
      .select(TICKET_LIST_FIELDS)
      .order("updated_at", { ascending: false })
      .limit(limit);

    if (error) throw error;
    return (data ?? []) as unknown as PortalTicketItem[];
  },

  /** Versión simplificada (sin paginación) para compatibilidad. */
  async fetchMyTickets(): Promise<MisSolicitudeItem[]> {
    const tickets = await this.fetchPortalTickets();
    return tickets as MisSolicitudeItem[];
  },

  /** Detalle de un ticket del portal (lanza si el usuario no tiene alcance). */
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

  /** Última respuesta pública por ticket (sin notas internas). */
  async fetchLastComments(ticketIds: string[]): Promise<Record<string, TicketComment>> {
    if (ticketIds.length === 0) return {};
    const { data, error } = await supabase
      .from("ticket_comments")
      .select("id, ticket_id, comment, created_at, user_id, is_internal")
      .in("ticket_id", ticketIds)
      .eq("is_internal", false)
      .order("created_at", { ascending: false });

    if (error || !data) return {};

    const byTicket: Record<string, TicketComment> = {};
    for (const raw of data as unknown as TicketComment[]) {
      if (!byTicket[raw.ticket_id]) byTicket[raw.ticket_id] = raw;
    }
    return byTicket;
  },

  /** Crea un ticket desde el portal o una solicitud de prueba interna. */
  async createTicket(input: CreatePortalTicketInput): Promise<CreatedPortalTicket> {
    const body = new FormData();
    body.append("title", input.title);
    body.append("description", input.description);
    if (input.categoryId) body.append("category_id", input.categoryId);
    if (input.branchId) body.append("branch_id", input.branchId);
    if (input.isTestRequest) body.append("is_test_request", "true");
    for (const file of input.files ?? []) body.append("evidencia", file);

    const { data: tokenData } = await supabase.auth.getSession();
    const token = tokenData?.session?.access_token ?? null;
    const functionUrl = `${(supabase.functions as unknown as { url: string }).url}/create-portal-ticket`;

    const res = await fetch(functionUrl, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body,
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json?.error ?? "No se pudo crear la solicitud");
    }
    return json.ticket as CreatedPortalTicket;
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

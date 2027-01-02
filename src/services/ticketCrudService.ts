import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { Ticket } from "@/types/helpdesk";
import { notificationService } from "./notificationService";
import { auditLog } from "@/utils/auditHelper";
import { ticketHistoryService } from "./ticketHistoryService";
import { ticketPriorityService } from "./ticketPriorityService";
import { esCanalOficial, type CanalOficial } from "@/types/channels";
import { DEFAULT_TICKET_SORT, type TicketSort } from "@/utils/ticketSorting";

export interface TicketFilters {
  status?: string;
  priority?: string;
  calculated_priority?: string;
  category?: string;
  search?: string;
  assignedTo?: string;
  assigneeId?: string;
  clientId?: string;
  branchId?: string;
  policyTier?: string;
  slaStatus?: string;
  /** Canal oficial: email, phone, manual, in_person o whatsapp. */
  channel?: CanalOficial | "";
  /** Orden de la lista. Por defecto: más recientes primero. */
  sort?: TicketSort;
}

export interface PaginatedTickets {
  tickets: Ticket[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface TicketStats {
  total: number;
  nuevos: number;
  abiertos: number;
  cerrados: number;
}

/** Fila devuelta por la RPC `ticket_stats()` (agregado único con FILTER). */
interface TicketStatsRow {
  total?: number | null;
  nuevos?: number | null;
  abiertos?: number | null;
  cerrados?: number | null;
}

export const ticketCrudService = {
  async fetchTicketStats(): Promise<TicketStats> {
    // Una sola llamada RPC en lugar de 4 COUNT(*) exactos disparados en
    // paralelo (4 escaneos completos de `tickets` por carga de página).
    // `ticket_stats()` colapsa los conteos en un único aggregate con FILTER y
    // es SECURITY INVOKER: las políticas RLS se siguen aplicando, de modo que
    // el Portal de Soporte sólo cuenta sus propios tickets.
    const { data, error } = await (supabase as any).rpc("ticket_stats");

    if (error) throw error;

    const row = (Array.isArray(data) ? data[0] : data) as TicketStatsRow | null;

    return {
      total: Number(row?.total ?? 0),
      nuevos: Number(row?.nuevos ?? 0),
      abiertos: Number(row?.abiertos ?? 0),
      cerrados: Number(row?.cerrados ?? 0),
    };
  },

  async fetchTickets(page: number = 1, pageSize: number = 20, filters?: TicketFilters) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    // Una sola request en lugar de dos (count exact + fetch). PostgREST
    // devuelve el total en la cabecera Content-Range de la misma respuesta.
    // Con los índices de la Fase 0 el count exacto sobre `tickets` cuesta
    // ~5 ms (antes la consulta completa tardaba ~1.600 ms por el RLS).
    let query = supabase.from("tickets" as any).select(
      `
        id, ticket_number, title, status, priority,
        category_id, client_id, assigned_to, created_by, created_at, updated_at,
        sender_email, sender_name,
        calculated_priority,
        policy_tier_snapshot,
        sla_due_at,
        requires_admin_clearance,
        incident_severity,
        channel,
        branch_id,
        contact_id,
        ticket_categories(id, name, color),
        helpdesk_clients(id, full_name, email, business_units(name)),
        contacts(id, full_name, email, accounts(commercial_name)),
        branches(id, name, accounts(commercial_name)),
        policy_plans!policy_tier_snapshot(id, name, color_hex),
        profiles:created_by(full_name, username),
        assigned_profile:assigned_to(full_name, username)
      `,
      { count: "exact" },
    );

    if (filters) {
      if (filters.status === "mis_tickets" && filters.assignedTo) {
        query = query.eq("assigned_to", filters.assignedTo).in("status", ["abierto", "nuevo"]);
      } else if (filters.status === "todos") {
        // Vista "Todos": sin restricción de estado (incluye cerrados).
      } else if (filters.status === "abiertos") {
        // Vista "Abiertos": cualquier ticket aún no cerrado.
        query = query.in("status", ["sin_asignar", "nuevo", "abierto", "pendiente"]);
      } else if (filters.status) {
        query = query.eq("status", filters.status);
      } else {
        query = query.in("status", ["abierto", "nuevo"]);
      }

      if (filters.assigneeId && filters.status !== "mis_tickets") {
        query = query.eq("assigned_to", filters.assigneeId);
      }

      if (filters.priority) {
        query = query.eq("priority", filters.priority);
      }

      if (filters.calculated_priority) {
        query = query.eq("calculated_priority", filters.calculated_priority);
      }

      if (filters.category) {
        query = query.eq("category_id", filters.category);
      }

      if (filters.search) {
        const searchPattern = `%${filters.search}%`;
        query = query.or(`ticket_number.ilike.${searchPattern},title.ilike.${searchPattern}`);
      }

      if (filters.clientId) {
        query = query.eq("client_id", filters.clientId);
      }

      if (filters.branchId) {
        query = query.eq("branch_id", filters.branchId);
      }

      if (filters.policyTier) {
        query = query.eq("policy_tier_snapshot", filters.policyTier);
      }

      if (filters.slaStatus) {
        const now = new Date().toISOString();
        if (filters.slaStatus === "overdue") {
          query = query.lt("sla_due_at", now).not("sla_due_at", "is", null);
        } else if (filters.slaStatus === "warning") {
          const twoHoursLater = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
          query = query.gte("sla_due_at", now).lte("sla_due_at", twoHoursLater);
        } else if (filters.slaStatus === "ok") {
          const twoHoursLater = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
          query = query.gt("sla_due_at", twoHoursLater);
        } else if (filters.slaStatus === "none") {
          query = query.is("sla_due_at", null);
        }
      }

      if (filters.channel) {
        if (!esCanalOficial(filters.channel)) {
          throw new Error("Canal inválido. Selecciona un canal oficial de Komanda.");
        }
        const canal = filters.channel;
        // Canal efectivo del ticket: los tickets manuales guardan el canal real
        // de la comunicación en `interaction_channel`; si no existe, el canal
        // efectivo es `manual`. Los valores históricos `other` se agrupan como
        // `manual` para no perder trazabilidad en el filtro.
        if (canal === "manual") {
          query = query
            .eq("channel", "manual")
            .or("interaction_channel.is.null,interaction_channel.eq.manual,interaction_channel.eq.other");
        } else {
          query = query.or(
            `channel.eq.${canal},and(channel.eq.manual,interaction_channel.eq.${canal})`,
          );
        }
      }
    } else {
      query = query.in("status", ["abierto", "nuevo"]);
    }

    // Orden por defecto: más reciente a más antiguo (created_at descendente,
    // desempatando por ticket_number e id descendente).
    const sort = filters?.sort ?? DEFAULT_TICKET_SORT;
    switch (sort) {
      case "antiguos":
        query = query
          .order("created_at", { ascending: true })
          .order("ticket_number", { ascending: true })
          .order("id", { ascending: true });
        break;
      case "actividad":
        query = query
          .order("updated_at", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false })
          .order("ticket_number", { ascending: false })
          .order("id", { ascending: false });
        break;
      case "sla":
        // Vencidos o próximos a vencer primero; sin SLA al final.
        query = query
          .order("sla_due_at", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: false })
          .order("ticket_number", { ascending: false })
          .order("id", { ascending: false });
        break;
      case "recientes":
      default:
        query = query
          .order("created_at", { ascending: false })
          .order("ticket_number", { ascending: false })
          .order("id", { ascending: false });
        break;
    }

    const { data, count, error } = await query.range(from, to);

    if (error) throw error;

    const totalCount = count ?? 0;
    return {
      tickets: data as any as Ticket[],
      totalCount,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    } as PaginatedTickets;
  },

  async fetchTicketById(ticketId: string) {
    const { data, error } = await supabase
      .from("tickets" as any)
      .select(`
        id, ticket_number, title, description, description_html, status, priority,
        category_id, client_id, asset_id, assigned_to, created_by, created_at, updated_at,
        closed_at, merged_into, merged_at, sender_email, sender_name,
        calculated_priority,
        policy_tier_snapshot,
        sla_due_at,
        requires_admin_clearance,
        incident_severity,
        channel,
        interaction_channel,
        interaction_role,
        branch_id,
        contact_id,
        ticket_categories(id, name, color, description, requires_asset),
        helpdesk_clients(id, full_name, email, phone, business_unit_id, has_global_asset_access, business_units(name)),
        contacts(id, full_name, email, role, accounts(commercial_name)),
        branches(id, name, timezone, accounts(commercial_name)),
        policy_plans!policy_tier_snapshot(id, name, color_hex, icon_name, priority_weight, sla_response_minutes),
        assets:asset_id(id, serial_number, brand, model, description, equipment_types(name), business_units(name)),
        profiles:created_by(full_name, username),
        assigned_profile:assigned_to(full_name, username, avatar_url),
        ticket_phone_attentions(*)
      `)
      .eq("id", ticketId)
      .single();

    if (error) throw error;
    return data as any as Ticket;
  },

  async fetchTicketByNumber(ticketNumber: string) {
    const { data, error } = await supabase
      .from("tickets" as any)
      .select("id, ticket_number, title")
      .eq("ticket_number", ticketNumber)
      .single();

    if (error) return null;
    return data;
  },

  async createTicket(ticketData: Partial<Ticket>) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Auto-calcular prioridad y SLA si se proporciona branch_id e incident_severity
    let calculatedFields: Partial<Ticket> = {};
    if (ticketData.branch_id && ticketData.incident_severity) {
      try {
        const calculados = await ticketPriorityService.calculateForTicketCreation(
          ticketData.branch_id,
          ticketData.incident_severity
        );
        // Solo se copian las columnas reales de `tickets`: `policy_name` viene
        // en el cálculo para mostrarse en la UI, pero no es una columna; si se
        // esparce en el INSERT, PostgREST responde 400 (PGRST204).
        calculatedFields = {
          calculated_priority: calculados.calculated_priority,
          sla_due_at: calculados.sla_due_at,
          requires_admin_clearance: calculados.requires_admin_clearance,
          policy_tier_snapshot: calculados.policy_tier_snapshot,
        };
      } catch (err) {
        console.warn("No se pudo calcular prioridad automática:", err);
      }
    }

    // Obtener datos del contacto (nuevo) o cliente (legacy) para notificaciones
    let contactEmail: string | null = null;
    let contactName: string | null = null;
    
    if (ticketData.contact_id) {
      const { data: contactData } = await supabase
        .from("contacts")
        .select("email, full_name")
        .eq("id", ticketData.contact_id)
        .single();
      contactEmail = contactData?.email || null;
      contactName = contactData?.full_name || null;
    } else if (ticketData.client_id) {
      const { data: clientData } = (await supabase
        .from("helpdesk_clients" as any)
        .select("email, full_name")
        .eq("id", ticketData.client_id)
        .single()) as any;
      contactEmail = clientData?.email || null;
      contactName = clientData?.full_name || null;
    } else if (ticketData.sender_email) {
      // Tickets sin contacto/cliente registrado (por ejemplo, remitentes
      // externos): el correo de notificación va al remitente original.
      contactEmail = ticketData.sender_email;
      contactName = ticketData.sender_name || null;
    }

    const status = ticketData.assigned_to ? "abierto" : "nuevo";

    const { data, error } = await supabase
      .from("tickets" as any)
      .insert({
        ...ticketData,
        ...calculatedFields,
        created_by: user?.id,
        status,
      })
      .select()
      .single();

    if (error) throw error;

    const ticket = data as any as Ticket;

    await auditLog.create(
      "helpdesk",
      "ticket",
      Number(ticket.id) || null,
      `${ticket.ticket_number}: ${ticket.title}`,
      { ticket_number: ticket.ticket_number, status: ticket.status, priority: ticket.priority },
    );

    await ticketHistoryService.log({
      ticketId: ticket.id,
      accion: "creado",
      detalle: `Ticket ${ticket.ticket_number} creado${ticketData.assigned_to ? " y asignado" : ""} · Prioridad ${ticket.priority}`,
      metadata: {
        canal: "web",
        ticket_number: ticket.ticket_number,
        status: ticket.status,
        priority: ticket.priority,
        category_id: ticket.category_id ?? null,
      },
    });

    if (user?.id && contactEmail) {
      await notificationService.notifyTicketCreated(
        ticket.id,
        ticket.ticket_number,
        user.id,
        contactEmail,
        contactName || "",
        ticket.title,
      );
    }

    if (ticketData.assigned_to) {
      const { data: assignedUser } = (await supabase
        .from("profiles" as any)
        .select("full_name")
        .eq("id", ticketData.assigned_to)
        .single()) as any;

      await notificationService.notifyTicketAssigned(
        ticket.id,
        ticket.ticket_number,
        ticketData.assigned_to,
        contactEmail || undefined,
        contactName || undefined,
        ticket.title,
        assignedUser?.full_name || "Un técnico",
      );
    }

    return ticket;
  },

  async updateTicket(
    ticketId: string,
    updates: Partial<Ticket>,
    autoAssign: boolean = true,
    notificationOptions?: {
      closingComment?: string;
      attachments?: { filename: string; url: string }[];
    },
  ) {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: currentTicket } = (await supabase
      .from("tickets" as any)
      .select(`
        *, 
        created_by, 
        assigned_to,
        contact_id,
        sender_email,
        sender_name,
        contacts(email, full_name),
        helpdesk_clients(email, full_name)
      `)
      .eq("id", ticketId)
      .single()) as any;

    const recipientEmail =
      currentTicket?.contacts?.email ||
      currentTicket?.helpdesk_clients?.email ||
      currentTicket?.sender_email ||
      null;
    const recipientName =
      currentTicket?.contacts?.full_name ||
      currentTicket?.helpdesk_clients?.full_name ||
      currentTicket?.sender_name ||
      null;

    // Al vincular/cambiar un contacto B2B, recalcular sucursal, póliza,
    // prioridad calculada y SLA con el contexto vigente del contacto.
    if (updates.contact_id !== undefined) {
      if (updates.contact_id) {
        try {
          const severity: "critical" | "high" | "medium" | "low" =
            (updates.incident_severity as "critical" | "high" | "medium" | "low" | null | undefined) ??
            (currentTicket?.incident_severity as "critical" | "high" | "medium" | "low" | null | undefined) ??
            "medium";
          const ctx = await ticketPriorityService.resolveContactContext(
            updates.contact_id,
            severity,
          );
          if (ctx?.branch_id) {
            updates.branch_id = ctx.branch_id;
            updates.calculated_priority = ctx.calculated_priority;
            updates.sla_due_at = ctx.sla_due_at;
            updates.requires_admin_clearance = ctx.requires_admin_clearance ?? false;
            updates.policy_tier_snapshot = ctx.policy_tier;
            updates.incident_severity = ctx.incident_severity ?? severity;
          } else {
            updates.branch_id = null;
            updates.calculated_priority = null;
            updates.sla_due_at = null;
            updates.requires_admin_clearance = false;
            updates.policy_tier_snapshot = null;
          }
        } catch (error) {
          console.warn("No se pudo recalcular la prioridad B2B del contacto:", error);
        }
      } else {
        updates.branch_id = null;
        updates.calculated_priority = null;
        updates.sla_due_at = null;
        updates.requires_admin_clearance = false;
        updates.policy_tier_snapshot = null;
      }
    }

    if (autoAssign && updates.status && updates.status !== currentTicket?.status && user?.id) {
      if (currentTicket?.assigned_to !== user.id) {
        updates.assigned_to = user.id;
      }
    }

    // Auto-transición: al asignar un ticket "nuevo"/"sin_asignar" a un experto,
    // pasa automáticamente a "abierto" (si no se indicó un estatus explícito).
    const assignedChanged =
      updates.assigned_to !== undefined && updates.assigned_to !== currentTicket?.assigned_to;
    const assignedToSomeone = Boolean(updates.assigned_to);
    const currentStatus = (currentTicket?.status ?? "") as string;
    const statusNotExplicitlyChanged =
      updates.status === undefined || updates.status === currentTicket?.status;
    if (
      assignedChanged &&
      assignedToSomeone &&
      statusNotExplicitlyChanged &&
      (currentStatus === "nuevo" || currentStatus === "sin_asignar")
    ) {
      updates.status = "abierto";
    }

    // Consistencia closed_at: cerrar siempre sella fecha; reabrir (cerrado → otro,
    // manual o automático) siempre la limpia para no contaminar MTTR/SLA.
    if (updates.status && updates.status !== currentTicket?.status) {
      if (
        updates.status === "cerrado" &&
        (updates as Partial<Ticket> & { closed_at?: string | null }).closed_at === undefined
      ) {
        (updates as Partial<Ticket> & { closed_at?: string | null }).closed_at = nowUTC();
      }
      if (currentTicket?.status === "cerrado" && updates.status !== "cerrado") {
        (updates as Partial<Ticket> & { closed_at?: string | null }).closed_at = null;
      }
    }

    const { data, error } = await supabase
      .from("tickets" as any)
      .update(updates)
      .eq("id", ticketId)
      .select()
      .single();

    if (error) throw error;

    const ticket = data as any as Ticket;

    if (currentTicket) {
      await auditLog.update(
        "helpdesk",
        "ticket",
        Number(ticketId) || null,
        currentTicket,
        ticket,
        `${ticket.ticket_number}: ${ticket.title}`,
      );

      // Historial de movimientos: un row por campo relevante cambiado
      const trackedFields: {
        key: keyof Ticket;
        accion:
          | "estatus"
          | "asignacion"
          | "categoria"
          | "prioridad"
          | "cliente"
          | "activo"
          | "edicion";
        campo: string;
      }[] = [
        { key: "status", accion: "estatus", campo: "status" },
        { key: "assigned_to", accion: "asignacion", campo: "assigned_to" },
        { key: "category_id", accion: "categoria", campo: "category_id" },
        { key: "priority", accion: "prioridad", campo: "priority" },
        { key: "client_id", accion: "cliente", campo: "client_id" },
        { key: "asset_id", accion: "activo", campo: "asset_id" },
      ];

      // Resolver nombres legibles solo si hubo cambios en esas dimensiones
      const needsNames =
        updates.assigned_to !== undefined && updates.assigned_to !== currentTicket.assigned_to;
      const needsCategories =
        updates.category_id !== undefined && updates.category_id !== currentTicket.category_id;

      let assigneeName: string | null = null;
      let prevAssigneeName: string | null = null;
      if (needsNames) {
        const ids = [updates.assigned_to, currentTicket.assigned_to].filter(Boolean) as string[];
        if (ids.length > 0) {
          const { data: profiles } = (await supabase
            .from("profiles" as any)
            .select("id, full_name, username")
            .in("id", ids)) as any;
          const byId = new Map(
            (profiles ?? []).map((p: any) => [p.id, p.full_name || p.username || null]),
          );
          // Nunca persistir el UUID en el detalle: si el perfil no se resuelve,
          // usar una etiqueta amigable para que el historial muestre nombre, no id.
          assigneeName = updates.assigned_to
            ? (byId.get(updates.assigned_to as string) ?? "Usuario")
            : "Sin asignar";
          prevAssigneeName = currentTicket.assigned_to
            ? (byId.get(currentTicket.assigned_to) ?? "Usuario")
            : "Sin asignar";
        } else {
          assigneeName = "Sin asignar";
          prevAssigneeName = "Sin asignar";
        }
      }

      let categoryName: string | null = null;
      let prevCategoryName: string | null = null;
      if (needsCategories) {
        const ids = [updates.category_id, currentTicket.category_id].filter(Boolean) as string[];
        if (ids.length > 0) {
          const { data: cats } = (await supabase
            .from("ticket_categories" as any)
            .select("id, name")
            .in("id", ids)) as any;
          const byId = new Map((cats ?? []).map((c: any) => [c.id, c.name]));
          categoryName = updates.category_id
            ? (byId.get(updates.category_id as string) ?? String(updates.category_id))
            : "Sin categoría";
          prevCategoryName = currentTicket.category_id
            ? (byId.get(currentTicket.category_id) ?? String(currentTicket.category_id))
            : "Sin categoría";
        } else {
          categoryName = "Sin categoría";
          prevCategoryName = "Sin categoría";
        }
      }

      for (const { key, accion, campo } of trackedFields) {
        if (updates[key] === undefined || updates[key] === (currentTicket as any)[key]) continue;
        const oldVal = (currentTicket as any)[key] ?? null;
        const newVal = (updates as any)[key] ?? null;

        let detalle: string;
        if (accion === "estatus") {
          detalle = `${oldVal ?? "—"} → ${newVal ?? "—"}`;
          if (newVal === "cerrado") detalle = `Ticket cerrado (${oldVal} → cerrado)`;
          if (oldVal === "cerrado" && newVal !== "cerrado")
            detalle = `Ticket reabierto (cerrado → ${newVal})`;
        } else if (accion === "asignacion") {
          detalle = `Asignado a ${assigneeName} (antes: ${prevAssigneeName})`;
        } else if (accion === "categoria") {
          detalle = `Categoría: ${prevCategoryName} → ${categoryName}`;
        } else {
          detalle = `${campo}: ${oldVal ?? "—"} → ${newVal ?? "—"}`;
        }

        await ticketHistoryService.log({
          ticketId,
          accion:
            accion === "estatus" && oldVal === "cerrado" && newVal !== "cerrado"
              ? "reapertura"
              : accion,
          detalle,
          campo,
          valorAnterior: oldVal === null || oldVal === undefined ? null : String(oldVal),
          valorNuevo: newVal === null || newVal === undefined ? null : String(newVal),
          metadata: {
            canal: "web",
            auto_assign: campo === "assigned_to" ? Boolean(autoAssign) : undefined,
          },
        });
      }

      // Título / descripción editados (no entra en las dimensiones anteriores)
      if (
        (updates.title !== undefined && updates.title !== currentTicket.title) ||
        (updates.description !== undefined && updates.description !== currentTicket.description)
      ) {
        await ticketHistoryService.log({
          ticketId,
          accion: "edicion",
          detalle:
            updates.title !== undefined && updates.title !== currentTicket.title
              ? `Título actualizado: ${updates.title}`
              : "Descripción actualizada",
          metadata: { canal: "web" },
        });
      }

      if (updates.status && updates.status !== currentTicket.status) {
        if (updates.status === "cerrado") {
          // El correo de cierre depende del destinatario, no de que el ticket
          // tenga un usuario creador (los tickets recibidos por correo pueden
          // tener un actor de sistema o no tener `created_by`).
          await notificationService.notifyTicketClosed(
            ticket.id,
            ticket.ticket_number,
            recipientEmail,
            recipientName || undefined,
            ticket.title,
            notificationOptions?.closingComment || "",
            notificationOptions?.attachments,
            currentTicket.created_by,
          );
        } else if (currentTicket.created_by) {
          await notificationService.notifyStatusChange(
            ticket.id,
            ticket.ticket_number,
            currentTicket.created_by,
            updates.status,
            recipientEmail,
            recipientName || undefined,
            ticket.title,
            currentTicket.assigned_to,
          );
        }
      }

      if (updates.assigned_to && updates.assigned_to !== currentTicket.assigned_to) {
        const { data: assignedUser } = (await supabase
          .from("profiles" as any)
          .select("full_name")
          .eq("id", updates.assigned_to)
          .single()) as any;

        // El push al técnico no depende del correo del cliente.
        await notificationService.notifyTicketAssigned(
          ticket.id,
          ticket.ticket_number,
          updates.assigned_to,
          recipientEmail,
          recipientName || undefined,
          ticket.title,
          assignedUser?.full_name || "Un técnico",
        );
      }

      if (updates.category_id && updates.category_id !== currentTicket.category_id) {
        const suggestedId = currentTicket.categoria_sugerida_id || currentTicket.category_id;
        if (suggestedId && suggestedId !== updates.category_id) {
          const { error: corrError } = await supabase
            .from("ticket_category_corrections" as any)
            .insert({
              ticket_id: ticket.id,
              categoria_sugerida_id: suggestedId,
              categoria_corregida_id: updates.category_id,
              usuario_id: user?.id,
            });

          if (corrError) {
            console.error("Error recording category correction:", corrError);
          }
        }
      }
    }

    return ticket;
  },

  async deleteTicket(ticketId: string) {
    const { data: ticket } = (await supabase
      .from("tickets" as any)
      .select("ticket_number, title")
      .eq("id", ticketId)
      .single()) as any;

    // H-05: recuperar adjuntos antes de borrar sus filas para eliminar también
    // los objetos del backend (Storage o Cloudinary) y no dejar huérfanos.
    const { data: attachments } = (await supabase
      .from("ticket_attachments" as any)
      .select("file_path, storage_backend")
      .eq("ticket_id", ticketId)) as {
      data: Array<{ file_path: string; storage_backend: string | null }> | null;
    };

    const storagePaths: string[] = [];
    const cloudinaryIds: string[] = [];
    for (const att of attachments ?? []) {
      if (!att?.file_path) continue;
      if (att.storage_backend === "cloudinary") {
        cloudinaryIds.push(att.file_path);
      } else {
        storagePaths.push(att.file_path);
      }
    }

    // Delete related records first, with error handling
    const { error: commentsError } = await supabase
      .from("ticket_comments")
      .delete()
      .eq("ticket_id", ticketId);

    if (commentsError) {
      console.error("Error deleting ticket comments:", commentsError);
      throw commentsError;
    }

    const { error: attachmentsError } = await supabase
      .from("ticket_attachments")
      .delete()
      .eq("ticket_id", ticketId);

    if (attachmentsError) {
      console.error("Error deleting ticket attachments:", attachmentsError);
      throw attachmentsError;
    }

    const { error: notificationsError } = await supabase
      .from("ticket_notifications")
      .delete()
      .eq("ticket_id", ticketId);

    if (notificationsError) {
      console.error("Error deleting ticket notifications:", notificationsError);
      throw notificationsError;
    }

    // Finally delete the ticket itself
    const { error } = await supabase.from("tickets").delete().eq("id", ticketId);

    if (error) throw error;

    // H-05: borrado best-effort de los objetos después de borrar las filas del
    // ticket. Si falla, se registra pero no se revierte el borrado ya hecho.
    for (let i = 0; i < storagePaths.length; i += 100) {
      const chunk = storagePaths.slice(i, i + 100);
      const { error: removeError } = await supabase.storage
        .from("ticket-attachments")
        .remove(chunk);
      if (removeError) {
        console.error("Error eliminando objetos de Storage del ticket:", removeError);
      }
    }
    for (const publicId of cloudinaryIds) {
      try {
        const { error: cloudError } = await supabase.functions.invoke(
          "delete-cloudinary-asset",
          { body: { public_id: publicId, resource_type: "auto" } },
        );
        if (cloudError) {
          console.error("Error eliminando asset de Cloudinary del ticket:", cloudError);
        }
      } catch (cloudErr) {
        console.error("Error eliminando asset de Cloudinary del ticket:", cloudErr);
      }
    }

    await auditLog.delete(
      "helpdesk",
      "ticket",
      Number(ticketId) || null,
      ticket ? `${ticket.ticket_number}: ${ticket.title}` : undefined,
    );
  },

  async mergeTicket(sourceTicketId: string, targetTicketNumber: string) {
    const { data: targetTicket, error: findError } = await supabase
      .from("tickets" as any)
      .select("id, ticket_number")
      .eq("ticket_number", targetTicketNumber)
      .single();

    if (findError || !targetTicket) {
      throw new Error("Ticket destino no encontrado");
    }

    if ((targetTicket as any).id === sourceTicketId) {
      throw new Error("No puedes fusionar un ticket consigo mismo");
    }

    const { data: sourceTicket } = (await supabase
      .from("tickets" as any)
      .select("ticket_number, title, description")
      .eq("id", sourceTicketId)
      .single()) as any;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    await supabase.from("ticket_comments" as any).insert({
      ticket_id: (targetTicket as any).id,
      user_id: user?.id,
      comment: `📎 **Ticket fusionado:** ${sourceTicket.ticket_number}\n\n**Título:** ${sourceTicket.title}\n\n**Descripción:** ${sourceTicket.description}`,
      is_internal: false,
    });

    const { error: updateError } = await supabase
      .from("tickets" as any)
      .update({
        status: "cerrado",
        merged_into: (targetTicket as any).id,
        merged_at: nowUTC(),
        closed_at: nowUTC(),
      })
      .eq("id", sourceTicketId);

    if (updateError) throw updateError;

    await ticketHistoryService.log({
      ticketId: sourceTicketId,
      accion: "fusion",
      detalle: `Fusionado en ${(targetTicket as any).ticket_number}`,
      metadata: { canal: "web", destino_ticket_id: (targetTicket as any).id },
    });
    await ticketHistoryService.log({
      ticketId: (targetTicket as any).id,
      accion: "fusion",
      detalle: `Recibió fusión de ${sourceTicket.ticket_number}: ${sourceTicket.title}`,
      metadata: { canal: "web", origen_ticket_id: sourceTicketId },
    });

    return targetTicket;
  },
};

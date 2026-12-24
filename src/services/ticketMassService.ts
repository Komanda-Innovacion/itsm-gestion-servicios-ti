import { supabase } from "@/integrations/supabase/client";
import { Ticket } from "@/types/helpdesk";
import { notificationService } from "./notificationService";

export interface MassTicketRequest {
  title: string;
  description: string;
  priority: Ticket["priority"];
  category_id: string;
  client_ids: string[];
  assigned_to?: string | null;
}

export const ticketMassService = {
  async createMassTickets(request: MassTicketRequest) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const results = {
      success: 0,
      failed: 0,
      errors: [] as { clientId: string; error: string }[],
    };

    for (const clientId of request.client_ids) {
      try {
        // 1. Fetch client details for notification and "Tower Pizza IA" check
        const { data: clientData, error: clientError } = await supabase
          .from("helpdesk_clients" as any)
          .select("email, full_name, business_units(name)")
          .eq("id", clientId)
          .single();

        if (clientError || !clientData) {
          throw new Error(`Cliente no encontrado: ${clientId}`);
        }

        const businessUnitName = clientData.business_units?.name || "";
        const isTowerPizzaIA = businessUnitName === "Tower Pizza IA";

        // 2. Create the ticket
        const { data: ticket, error: ticketError } = await supabase
          .from("tickets" as any)
          .insert({
            title: request.title,
            description: request.description,
            priority: request.priority,
            category_id: request.category_id,
            client_id: clientId,
            assigned_to: request.assigned_to || null,
            created_by: user.id,
            status: request.assigned_to ? "abierto" : "nuevo",
          })
          .select("id, ticket_number, title")
          .single();

        if (ticketError) {
          console.error(`Error inserting ticket for client ${clientId}:`, ticketError);
          throw ticketError;
        }

        // 3. Notificaciones: el push a administradores y el aviso en la campana
        //    siempre se emiten; el correo al cliente no se manda en Tower Pizza IA.
        const skipEmail = isTowerPizzaIA;
        if (skipEmail) {
          console.log(`Sin correo para Tower Pizza IA: ${ticket.ticket_number}`);
        }

        await notificationService.notifyTicketCreated(
          ticket.id,
          ticket.ticket_number,
          user.id,
          clientData.email,
          clientData.full_name,
          ticket.title,
          { skipEmail },
        );

        if (request.assigned_to) {
          const { data: assignedUser } = (await supabase
            .from("profiles" as any)
            .select("full_name")
            .eq("id", request.assigned_to)
            .single()) as any;

          await notificationService.notifyTicketAssigned(
            ticket.id,
            ticket.ticket_number,
            request.assigned_to,
            clientData.email,
            clientData.full_name,
            ticket.title,
            assignedUser?.full_name || "Un técnico",
          );
        }

        results.success++;
      } catch (error: any) {
        results.failed++;
        results.errors.push({ clientId, error: error.message });
      }
    }

    return results;
  },
};

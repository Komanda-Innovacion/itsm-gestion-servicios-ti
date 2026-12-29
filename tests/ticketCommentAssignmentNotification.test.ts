/**
 * Regresión: al comentar un ticket sin asignar, el técnico queda auto-asignado
 * y debe salir el correo de asignación al contacto del ticket. Antes
 * `addComment` solo leía `helpdesk_clients` y `sender_email`, así que los
 * tickets B2B (con `contact_id`) se quedaban sin destinatario y sin correo.
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";

const getUser = vi.fn();
const single = vi.fn();
const updateEq = vi.fn();
const insertCommentSingle = vi.fn();
const notifyTicketAssigned = vi.fn();
const notifyCommentAdded = vi.fn();
const historyLog = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: () => getUser() },
    from: vi.fn((tabla: string) => {
      if (tabla === "tickets") {
        return {
          select: () => ({
            eq: () => ({ single }),
          }),
          update: () => ({ eq: updateEq }),
        };
      }
      if (tabla === "profiles") {
        return {
          select: () => ({
            eq: () => ({ single }),
          }),
        };
      }
      if (tabla === "ticket_comments") {
        return {
          insert: () => ({
            select: () => ({ single: insertCommentSingle }),
          }),
        };
      }
      throw new Error(`Tabla no esperada: ${tabla}`);
    }),
  },
}));

vi.mock("@/services/notificationService", () => ({
  notificationService: {
    notifyTicketAssigned: (...args: unknown[]) => notifyTicketAssigned(...args),
    notifyCommentAdded: (...args: unknown[]) => notifyCommentAdded(...args),
  },
}));

vi.mock("@/services/ticketHistoryService", () => ({
  ticketHistoryService: { log: (...args: unknown[]) => historyLog(...args) },
  excerpt: (texto: string) => texto.slice(0, 120),
}));

import { ticketCommentService } from "@/services/ticketCommentService";

describe("ticketCommentService · auto-asignación", () => {
  beforeEach(() => {
    getUser.mockReset();
    single.mockReset();
    updateEq.mockReset();
    insertCommentSingle.mockReset();
    notifyTicketAssigned.mockReset();
    notifyCommentAdded.mockReset();
    historyLog.mockReset();

    getUser.mockResolvedValue({ data: { user: { id: "tecnico-1" } } });
    updateEq.mockResolvedValue({ error: null });
    insertCommentSingle.mockResolvedValue({
      data: { id: "c1", comment: "Voy a revisar" },
      error: null,
    });
    notifyTicketAssigned.mockResolvedValue(undefined);
    notifyCommentAdded.mockResolvedValue(undefined);
    historyLog.mockResolvedValue(undefined);
  });

  it("resuelve el destinatario en contacts y envía el correo de asignación", async () => {
    single
      // 1) ticket
      .mockResolvedValueOnce({
        data: {
          ticket_number: "TCK-9",
          title: "Sin red en sucursal",
          status: "nuevo",
          created_by: "autor-1",
          assigned_to: null,
          closed_at: null,
          updated_at: null,
          contact_id: "contacto-1",
          sender_email: null,
          sender_name: null,
          contacts: { email: "usuario@empresa.mx", full_name: "María López" },
          helpdesk_clients: null,
        },
      })
      // 2) perfil del técnico que comenta
      .mockResolvedValueOnce({
        data: { full_name: "Luis Pérez", username: "lp", role: "tecnico" },
      });

    await ticketCommentService.addComment("t1", "Voy a revisar", true);

    expect(notifyTicketAssigned).toHaveBeenCalledWith(
      "t1",
      "TCK-9",
      "tecnico-1",
      "usuario@empresa.mx",
      "María López",
      "Sin red en sucursal",
      "Luis Pérez",
    );
  });

  it("usa sender_email como último recurso cuando no hay contacto ni cliente", async () => {
    single
      .mockResolvedValueOnce({
        data: {
          ticket_number: "TCK-10",
          title: "Solicitud por correo",
          status: "abierto",
          created_by: null,
          assigned_to: null,
          closed_at: null,
          updated_at: null,
          contact_id: null,
          sender_email: "externo@ejemplo.com",
          sender_name: "Remitente",
          contacts: null,
          helpdesk_clients: null,
        },
      })
      .mockResolvedValueOnce({
        data: { full_name: null, username: "tecnico", role: "admin" },
      });

    await ticketCommentService.addComment("t2", "Atendiendo", true);

    expect(notifyTicketAssigned).toHaveBeenCalledWith(
      "t2",
      "TCK-10",
      "tecnico-1",
      "externo@ejemplo.com",
      "Remitente",
      "Solicitud por correo",
      "tecnico",
    );
  });

  it("envía el correo de comentario en ticket creado por correo (created_by null)", async () => {
    single
      .mockResolvedValueOnce({
        data: {
          ticket_number: "TCK-000002",
          title: "Ayuda con un folio",
          status: "abierto",
          created_by: null,
          assigned_to: "tecnico-1",
          closed_at: null,
          updated_at: null,
          contact_id: "contacto-1",
          sender_email: "cliente@ejemplo.com",
          sender_name: "Plantería",
          contacts: { email: "cliente@ejemplo.com", full_name: "Plantería Vivero" },
          helpdesk_clients: null,
        },
      })
      .mockResolvedValueOnce({
        data: { full_name: "Edgar Avalos", username: "edgar", role: "owner" },
      });

    await ticketCommentService.addComment("t2", "Buenas tardes, ¿a qué día corresponde?", false);

    expect(notifyCommentAdded).toHaveBeenCalledWith(
      "t2",
      "TCK-000002",
      undefined,
      "Edgar Avalos",
      "cliente@ejemplo.com",
      "Plantería Vivero",
      "Ayuda con un folio",
      "Buenas tardes, ¿a qué día corresponde?",
      undefined,
      "tecnico-1",
    );
  });

  it("no envía correo cuando el propio autor del ticket comenta en el portal", async () => {
    single
      .mockResolvedValueOnce({
        data: {
          ticket_number: "TCK-11",
          title: "Solicitud del portal",
          status: "abierto",
          created_by: "tecnico-1",
          assigned_to: "tecnico-1",
          closed_at: null,
          updated_at: null,
          contact_id: null,
          sender_email: null,
          sender_name: null,
          contacts: null,
          helpdesk_clients: { email: "cliente@ejemplo.com", full_name: "Cliente" },
        },
      })
      .mockResolvedValueOnce({
        data: { full_name: "Cliente", username: "cliente", role: "cliente" },
      });

    await ticketCommentService.addComment("t3", "Agrego información", false);

    expect(notifyCommentAdded).not.toHaveBeenCalled();
  });
});

import { describe, it, expect } from "vite-plus/test";
import {
  renderAgentTicketAssignedEmail,
  agentTicketUrl,
} from "../supabase/functions/_shared/ticket-email.ts";
import {
  buildSlackAssignmentMessage,
  resolveProfileEmail,
  ticketAssignmentNotificationMessage,
  ticketAssignmentNotificationTitle,
} from "../supabase/functions/_shared/ticket-assignment.ts";

const base = {
  agentName: "Luis Pérez",
  ticketNumber: "TCK-000842",
  ticketId: "8f3c2b1a-1111-2222-3333-444455556666",
  ticketTitle: "NO PUEDO ACCEDER AL SISTEMA",
  clientName: "Ana Martínez",
  branchName: "Sucursal Centro",
  priority: "alta",
  slaDueAt: "2027-01-03T18:00:00Z",
  assignedBy: "María López",
};

describe("notificación de asignación de ticket", () => {
  it("resuelve el correo del agente desde Auth o username tipo correo", () => {
    expect(resolveProfileEmail("ricardo@komanda.mx", "ricardo")).toBe("ricardo@komanda.mx");
    expect(resolveProfileEmail(null, "ricardo@komanda.mx")).toBe("ricardo@komanda.mx");
    expect(resolveProfileEmail("", "ricardo")).toBe("");
  });

  it("arma el título y mensaje de la notificación in-app", () => {
    expect(ticketAssignmentNotificationTitle("TCK-000842")).toBe("Ticket asignado · #TCK-000842");
    expect(ticketAssignmentNotificationMessage("Falla de acceso", "María López")).toBe(
      "Falla de acceso · Asignado por María López",
    );
  });

  it("renderiza el correo al agente con el layout base y CTA a Komanda", () => {
    const html = renderAgentTicketAssignedEmail(base);

    expect(html).toContain("Se te ha asignado un ticket");
    expect(html).toContain("#TCK-000842");
    expect(html).toContain("No puedo acceder al sistema");
    expect(html).toContain("Cliente");
    expect(html).toContain("Ana Martínez");
    expect(html).toContain("Sucursal");
    expect(html).toContain("Sucursal Centro");
    expect(html).toContain("Prioridad / SLA");
    expect(html).toContain("Alta");
    expect(html).toContain("Asignado por");
    expect(html).toContain("María López");
    expect(html).toContain("Abrir ticket en Komanda");
    expect(html).toContain(agentTicketUrl(base.ticketId));
    expect(html).toContain("/helpdesk/tickets/");
    expect(html).toContain("#F8FAFC");
    expect(html).toContain("#4F46E5");
    expect(html).toContain("#0F172A");
    expect(html).not.toContain("/portal/solicitud/");
  });

  it("personaliza el saludo con el nombre del agente", () => {
    const html = renderAgentTicketAssignedEmail({ ...base, agentName: "Ricardo Pérez" });

    expect(html).toContain("Hola Ricardo,");
    expect(html).not.toContain("Hola Luis Pérez,");
  });

  it("limpia prefijos Re:/Fwd: y normaliza mayúsculas sostenidas del título", () => {
    const html = renderAgentTicketAssignedEmail({
      ...base,
      ticketTitle: "Re: Fwd: SOLICITUD DE REPORTE DE HORA DE COMANDAS AZULIMO",
    });

    expect(html).toContain("Solicitud de reporte de hora de comandas azulimo");
    expect(html).not.toContain("Re:");
    expect(html).not.toContain("Fwd:");
    expect(html).not.toContain("SOLICITUD");
  });

  it("destaca el SLA vencido en rojo y usa el footer interno", () => {
    const html = renderAgentTicketAssignedEmail({
      ...base,
      slaDueAt: "2020-01-01T15:00:00Z",
    });

    expect(html).toContain("SLA vencido ·");
    expect(html).toContain("color:#DC2626;font-weight:600");
    expect(html).toContain("Komanda · Notificación interna de Help Desk");
    expect(html).toContain(
      "Responde directamente a este correo si deseas agregar una actualización al ticket.",
    );
    expect(html).not.toContain("¿Dudas? Escríbenos");
    expect(html).not.toContain("soporte@komanda.mx");
  });

  it("mantiene el SLA normal cuando aún está vigente", () => {
    const html = renderAgentTicketAssignedEmail({
      ...base,
      slaDueAt: "2027-01-03T18:00:00Z",
      now: "2027-01-02T16:00:00Z",
    });

    expect(html).not.toContain("SLA vencido");
    expect(html).toContain("SLA ");
  });

  it("escapa datos dinámicos del correo", () => {
    const html = renderAgentTicketAssignedEmail({
      ...base,
      ticketTitle: '<script>alert("x")</script>',
      assignedBy: "María & <Admin>",
    });
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("María &amp; &lt;Admin&gt;");
  });

  it("construye el mensaje de Slack con folio, agente, actor y enlace", () => {
    const message = buildSlackAssignmentMessage({
      ticketNumber: "TCK-000842",
      ticketTitle: "Falla de acceso",
      clientName: "Ana Martínez",
      branchName: "Sucursal Centro",
      priority: "critica",
      assignedToName: "Luis Pérez",
      assignedToEmail: "luis@komanda.mx",
      assignedByName: "María López",
      ticketUrl: agentTicketUrl(base.ticketId),
    });
    const serialized = JSON.stringify(message);

    expect(serialized).toContain("#TCK-000842");
    expect(serialized).toContain("Falla de acceso");
    expect(serialized).toContain("Ana Martínez · Sucursal Centro");
    expect(serialized).toContain("Crítica");
    expect(serialized).toContain("Luis Pérez");
    expect(serialized).toContain("María López");
    expect(serialized).toContain("/helpdesk/tickets/");
  });
});

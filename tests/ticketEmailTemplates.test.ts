/**
 * Tests de las plantillas de correo de tickets (_shared/ticket-email.ts).
 * Cubren las seis variantes, el escape de datos dinámicos, los enlaces al
 * Portal y la estructura mínima email-safe.
 */
import { describe, it, expect } from "vite-plus/test";
import {
  esc,
  portalTicketUrl,
  priorityChip,
  statusChip,
  renderTicketReceivedEmail,
  renderTicketCreatedEmail,
  renderCommentAddedEmail,
  renderStatusChangedEmail,
  renderTicketAssignedEmail,
  renderTicketClosedEmail,
} from "../supabase/functions/_shared/ticket-email.ts";

const base = {
  clientName: "Ana Martínez",
  ticketNumber: "TCK-000842",
  ticketId: "8f3c2b1a-1111-2222-3333-444455556666",
  ticketTitle: "No puedo acceder al sistema de facturación",
};

const surveyUrl = "https://sistemas.grupohorizonte.mx/encuesta?ticket=t1&number=TCK-000842";

function documents() {
  return {
    recibido: renderTicketReceivedEmail({
      ...base,
      subject: "Falla en impresora",
      categoryName: "Soporte técnico",
      priority: "alta",
      receivedAt: "2026-10-23T09:31:00Z",
    }),
    creado: renderTicketCreatedEmail({ ...base }),
    comentario: renderCommentAddedEmail({
      ...base,
      commenterName: "Luis Pérez",
      message: "<p>Ya revisé el acceso.</p>",
      attachments: [{ filename: "evidencia.png", url: "https://example.com/a.png" }],
    }),
    estado: renderStatusChangedEmail({ ...base, newStatus: "en_proceso" }),
    asignado: renderTicketAssignedEmail({ ...base, assignedTo: "Luis Pérez" }),
    cerrado: renderTicketClosedEmail({
      ...base,
      closingComment: "<p>Se restableció el acceso.</p>",
      surveyUrl,
      closedAt: "2026-10-23T15:05:00Z",
    }),
  };
}

describe("plantillas de correo de tickets", () => {
  it("escapa texto dinámico en contenido y atributos", () => {
    expect(esc('<script>alert("x")</script>')).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );

    const html = renderTicketReceivedEmail({
      ...base,
      clientName: 'Ana "La jefa" <admin>',
      subject: 'Falla <urgente> "Piso 3"',
      priority: "alta",
    });

    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;urgente&gt;");
    expect(html).toContain("&quot;La jefa&quot;");
  });

  it("muestra número de ticket, prioridad y fecha de recepción", () => {
    const html = documents().recibido;
    expect(html).toContain("TCK-000842");
    expect(html).toContain("Prioridad alta");
    expect(html).toContain("Soporte técnico");
    // "23 oct 2026" en horario de Ciudad de México
    expect(html).toContain("23 oct 2026");
  });

  it("enlaza al detalle del ticket en el Portal de Sistemas", () => {
    expect(portalTicketUrl(base.ticketId)).toBe(
      `https://sistemas.grupohorizonte.mx/portal/solicitud/${base.ticketId}`,
    );

    for (const html of Object.values(documents())) {
      expect(html).toContain("/portal");
    }
  });

  it("sanea el HTML de comentarios sin perder el formato", () => {
    const html = renderCommentAddedEmail({
      ...base,
      message:
        '<p>Revisado.</p><img src="x" onerror="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)">x</a>',
    });

    expect(html).toContain("<p>Revisado.</p>");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).not.toContain("javascript:");
    expect(html).toContain("max-width:100%");
  });

  it("usa el tono correcto en los chips de estado y prioridad", () => {
    expect(statusChip("cerrado")).toContain("#047857");
    expect(statusChip("pendiente")).toContain("#b45309");
    expect(priorityChip("alta")).toContain("#b91c1c");
    expect(priorityChip("baja")).toContain("#475569");
    expect(priorityChip("")).toBe("");
  });

  it("genera documentos completos y email-safe", () => {
    for (const html of Object.values(documents())) {
      expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
      expect(html).toContain('<html lang="es">');
      expect(html).toContain("max-width:600px");
      expect(html).toContain("display:none;max-height:0"); // preheader
      expect((html.match(/<table\b/gi) || []).length).toBe(
        (html.match(/<\/table>/gi) || []).length,
      );
    }
  });

  it("invita a responder el correo y no repite el portal en el pie", () => {
    for (const html of Object.values(documents())) {
      expect(html).toContain("Puedes responder este correo");
      const footer = html.slice(html.indexOf("Puedes responder este correo"));
      expect(footer).not.toContain("/portal");
    }
  });

  it("incluye la encuesta de satisfacción solo en el cierre", () => {
    const { cerrado, estado } = documents();
    // El href se escapa en el atributo: & → &amp;
    expect(cerrado).toContain(esc(surveyUrl));
    expect(cerrado).toContain("Calificar atención");
    expect(estado).not.toContain("Calificar atención");
  });
});

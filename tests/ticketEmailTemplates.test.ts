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
import {
  NOMBRE_ORGANIZACION_POR_DEFECTO,
  nombreOrganizacion,
  normalizarNombreOrganizacion,
} from "../supabase/functions/_shared/organizacion.ts";

const base = {
  clientName: "Ana Martínez",
  ticketNumber: "TCK-000842",
  ticketId: "8f3c2b1a-1111-2222-3333-444455556666",
  ticketTitle: "No puedo acceder al sistema de facturación",
};

const surveyUrl = "https://ejemplo.com/encuesta?ticket=t1&number=TCK-000842";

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
      `https://ejemplo.com/portal/solicitud/${base.ticketId}`,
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

  it("moderniza el ticket creado con encabezado limpio, CTA único y sin duplicados", () => {
    const html = renderTicketCreatedEmail({ ...base });

    // Encabezado blanco con identificador y título en índigo/oscuro.
    expect(html).toContain("Tu solicitud ha sido registrada");
    expect(html).toContain('color:#4F46E5;">');
    expect(html).toContain("background-color:#ffffff");
    expect(html).toContain("font-size:20px");
    expect(html).toContain("font-weight:600");
    expect(html).toContain("color:#0F172A");
    expect(html).toContain("letter-spacing:0.05em");
    expect(html).toContain("KOMANDA · SOPORTE");

    // Número de ticket y badge Nuevo una sola vez, en la tarjeta.
    expect(html).toContain(`#${base.ticketNumber}`);
    expect(html).toContain("ui-monospace");
    expect(html.match(/>Nuevo</g)).toHaveLength(1);
    expect(html).toContain("background-color:#EEF2FF");
    expect(html).toContain("border:1px solid #C7D2FE");
    // El asunto/título solo aparece en la fila de la tarjeta.
    expect(html.split(esc(base.ticketTitle)).length - 1).toBe(1);

    // Tarjeta unificada con borde y radio 12px.
    expect(html).toContain("background-color:#F8FAFC");
    expect(html).toContain("border:1px solid #E2E8F0");
    expect(html).toContain("border-radius:12px");

    // Un único CTA al Portal, sin enlace redundante.
    expect(html.match(/Ver mi ticket en el Portal/g)).toHaveLength(1);
    expect(html).not.toContain("Ir al Portal de Sistemas");

    // Separador de respuesta y pie con indicación de adjuntos.
    expect(html).toContain("-- Por favor responda sobre esta línea --");
    expect(html).toContain("adjuntos a tu ticket");
  });

  it("aplica el layout base y evita repeticiones en Ticket Asignado", () => {
    const html = renderTicketAssignedEmail({ ...base, assignedTo: "Edgar Avalos" });

    // Encabezado claro sin repetir número ni agente.
    expect(html).toContain("Tu ticket fue asignado");
    expect(html).not.toContain(`Ticket ${base.ticketNumber} asignado`);
    expect(html.split("Edgar Avalos").length - 1).toBe(1);
    // Número de ticket visible una sola vez, con prefijo # y badge Asignado.
    expect(html.match(new RegExp(`#${base.ticketNumber}`, "g"))).toHaveLength(1);
    expect(html).toContain(`#${base.ticketNumber}`);
    expect(html).toContain(">Asignado<");
    expect(html).toContain("background-color:#ECFDF5");
    expect(html).toContain("color:#059669");
    expect(html).toContain("border:1px solid #A7F3D0");
    expect(html).toContain("Especialista asignado");
    expect(html).toContain("El técnico revisará tu solicitud y te contactará por este correo con avances o preguntas.");
    expect(html).toContain("soporte@komanda.mx");
    expect(html).not.toContain("Ir al Portal de Sistemas");
    expect(html.match(/Ver ticket en el Portal/g)).toHaveLength(1);
  });

  it("comparte el layout base y el CTA único en todas las variantes", () => {
    for (const html of Object.values(documents())) {
      expect(html).toContain("-- Por favor responda sobre esta línea --");
      expect(html).toContain("letter-spacing:0.05em");
      expect(html).toContain("font-size:20px");
      expect(html).toContain("background-color:#F8FAFC");
      expect(html).not.toContain("Ir al Portal de Sistemas");
      expect(html.match(/bgcolor="#4F46E5"/g)?.length).toBeGreaterThanOrEqual(1);
      // Un solo bloque de CTA hacia el detalle del ticket.
      expect(html.match(new RegExp(`/portal/solicitud/${base.ticketId}`, "g"))).toHaveLength(1);
    }
  });

  it("estiliza Nuevo Comentario con el layout base, cita índigo y título normalizado", () => {
    const html = renderCommentAddedEmail({
      ...base,
      ticketTitle: "FORMA DE PAGO",
      commenterName: "Luis Pérez",
      message: "<p>Ya revisé el acceso.</p>",
    });

    expect(html).toContain("Nueva actualización en tu ticket");
    expect(html).toContain("KOMANDA · SOPORTE");
    expect(html).toContain("-- Por favor responda sobre esta línea --");
    // Cita del agente sobre fondo claro con borde y encabezado índigo.
    expect(html).toContain("background-color:#F8FAFC;border-left:4px solid #4F46E5");
    expect(html).toContain("Comentario de Luis Pérez");
    // Título normalizado (no todo en mayúsculas).
    expect(html).toContain("Forma de pago");
    expect(html).not.toContain("FORMA DE PAGO");
    // CTA único índigo sin enlace redundante.
    expect(html).toContain("Ver ticket completo");
    expect(html).toContain("bgcolor=\"#4F46E5\"");
    expect(html).not.toContain("Ir al Portal de Sistemas");
  });

  it("aplica layout base, badge Cerrado y encuesta CSAT en Ticket Cerrado", () => {
    const html = renderTicketClosedEmail({
      ...base,
      ticketTitle: "FORMA DE PAGO",
      closingComment: "<p>Se restableció el acceso.</p>",
      surveyUrl,
      closedAt: "2026-10-23T15:05:00Z",
    });

    expect(html).toContain("Tu solicitud ha sido resuelta");
    expect(html).toContain("KOMANDA · SOPORTE");
    expect(html).toContain(`#${base.ticketNumber}`);
    expect(html).toContain(">Cerrado<");
    expect(html).toContain("background-color:#ECFDF5");
    expect(html).toContain("color:#059669");
    expect(html).toContain("border:1px solid #A7F3D0");
    expect(html).toContain("Forma de pago");
    expect(html).not.toContain("FORMA DE PAGO");
    // Solución aplicada con borde esmeralda de 3px.
    expect(html).toContain("Solución aplicada");
    expect(html).toContain("border-left:3px solid #10B981");
    // Encuesta CSAT limpia con botón índigo y estrellas enlazadas por rating.
    expect(html).toContain("background-color:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:20px;text-align:center");
    expect(html).not.toContain("#fffbeb");
    expect(html).not.toContain("#d97706");
    expect(html).toContain("Calificar atención");
    expect(html).toContain(esc(surveyUrl));
    for (const score of [1, 2, 3, 4, 5]) {
      expect(html).toContain(`rating=${score}`);
    }
    expect(html).toContain("bgcolor=\"#4F46E5\"");
    expect(html).not.toContain("Ir al Portal de Sistemas");
    expect(html).toContain("Si el problema continúa, puedes responder directamente a este correo");
  });

  it("incluye la encuesta de satisfacción solo en el cierre", () => {
    const { cerrado, estado } = documents();
    // El href se escapa en el atributo: & → &amp;
    expect(cerrado).toContain(esc(surveyUrl));
    expect(cerrado).toContain("Calificar atención");
    expect(estado).not.toContain("Calificar atención");
  });
});

describe("identidad organizacional en las plantillas de tickets", () => {
  const organizacion = "Grupo Elektra";

  /** Las seis variantes con la organización configurada. */
  function documentosConOrganizacion() {
    const comun = { ...base, organizacion };
    return [
      renderTicketReceivedEmail({
        ...comun,
        subject: "Falla en impresora",
        categoryName: "Soporte técnico",
        priority: "alta",
        receivedAt: "2026-10-23T09:31:00Z",
      }),
      renderTicketCreatedEmail({ ...comun }),
      renderCommentAddedEmail({ ...comun, commenterName: "Luis Pérez", message: "<p>Revisado.</p>" }),
      renderStatusChangedEmail({ ...comun, newStatus: "en_proceso" }),
      renderTicketAssignedEmail({ ...comun, assignedTo: "Luis Pérez" }),
      renderTicketClosedEmail({
        ...comun,
        closingComment: "<p>Resuelto.</p>",
        surveyUrl,
        closedAt: "2026-10-23T15:05:00Z",
      }),
    ];
  }

  it("muestra el nombre configurado en el encabezado y el pie de todas las variantes", () => {
    for (const html of documentosConOrganizacion()) {
      // Encabezado (versalitas) y pie (negrita).
      expect(html).toContain(`${esc(organizacion)} · Soporte`);
      expect(html).toContain(`<strong style="color:#475569;">${esc(organizacion)}</strong>`);
    }
  });

  it("ya no imprime el literal de relleno cuando hay nombre configurado", () => {
    for (const html of documentosConOrganizacion()) {
      expect(html).not.toContain(NOMBRE_ORGANIZACION_POR_DEFECTO);
    }
  });

  it("cae al nombre por defecto si la organización no está configurada", () => {
    // Sin `organizacion` (o con valores vacíos) se conserva el texto anterior.
    for (const html of [
      renderTicketReceivedEmail({ ...base, subject: "Falla" }),
      renderTicketCreatedEmail({ ...base }),
      renderCommentAddedEmail({ ...base, message: "<p>Revisado.</p>" }),
      renderStatusChangedEmail({ ...base, newStatus: "en_proceso" }),
      renderTicketAssignedEmail({ ...base, assignedTo: "Luis Pérez" }),
      renderTicketClosedEmail({ ...base, surveyUrl }),
    ]) {
      expect(html).toContain("KOMANDA · SOPORTE");
      expect(html).toContain(`<strong style="color:#475569;">${esc(NOMBRE_ORGANIZACION_POR_DEFECTO)}</strong>`);
    }
  });

  it("escapa el nombre de la organización en el HTML generado", () => {
    const html = renderTicketCreatedEmail({
      ...base,
      organizacion: 'Acme "S.A." <script>',
    });

    expect(html).not.toContain("<script");
    expect(html).toContain("&quot;S.A.&quot;");
    expect(html).toContain("&lt;script&gt;");
  });

  it("normaliza el nombre: recorta, colapsa espacios y limita la longitud", () => {
    expect(normalizarNombreOrganizacion("  Grupo   Elektra  ")).toBe("Grupo Elektra");
    expect(normalizarNombreOrganizacion("Grupo   Elektra")).toBe("Grupo Elektra");
    // Saltos de línea y tabuladores se colapsan en un solo espacio.
    expect(normalizarNombreOrganizacion("Grupo\n\tElectra")).toBe("Grupo Electra");
    expect(normalizarNombreOrganizacion("")).toBe(NOMBRE_ORGANIZACION_POR_DEFECTO);
    expect(normalizarNombreOrganizacion(null)).toBe(NOMBRE_ORGANIZACION_POR_DEFECTO);
    expect(normalizarNombreOrganizacion("   ")).toBe(NOMBRE_ORGANIZACION_POR_DEFECTO);
    expect(normalizarNombreOrganizacion("a".repeat(250))).toHaveLength(100);
  });

  it("usa el nombre por defecto cuando no se pasa ninguno explícito", () => {
    expect(nombreOrganizacion()).toBe(NOMBRE_ORGANIZACION_POR_DEFECTO);
    expect(nombreOrganizacion("   ")).toBe(NOMBRE_ORGANIZACION_POR_DEFECTO);
    expect(nombreOrganizacion("Grupo Elektra")).toBe("Grupo Elektra");
  });
});

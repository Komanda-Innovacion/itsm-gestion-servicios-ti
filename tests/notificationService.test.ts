/**
 * Pruebas de `notificationService` en lo relativo a Web Push.
 *
 * Regresión principal: el servicio llamaba a `fetch("/api/push-notifications")`,
 * una ruta inexistente; la petición recibía el `index.html` (HTTP 200) y el push
 * nunca se enviaba, sin ningún error. Aquí se fija el contrato correcto:
 *
 *  - Se invoca la Edge Function `send-push-notification` (no una URL relativa).
 *  - Un fallo de push NUNCA rechaza la promesa: la operación de negocio sigue.
 *  - Sin destinatarios no se invoca la función.
 *  - Las notificaciones de asignación/estado/comentario/cierre ya no dependen
 *    de que exista correo de cliente.
 */
import { describe, it, expect, vi, beforeEach } from "vite-plus/test";

const invoke = vi.fn();
const insert = vi.fn(() => Promise.resolve({ error: null }));
const profilesSelect = vi.fn();
const emailSettingsSelect = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: vi.fn(() => Promise.resolve({ data: { user: { id: "autor-1" } }, error: null })),
    },
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    from: vi.fn((tabla: string) => {
      if (tabla === "ticket_notifications") return { insert };
      if (tabla === "ticket_email_settings") {
        // from("ticket_email_settings").select(...).eq("id", 1).maybeSingle()
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: () => emailSettingsSelect(),
            }),
          }),
        };
      }
      // Cadena mínima: from("profiles").select("id").eq("role", "admin")
      return {
        select: () => ({
          eq: () => profilesSelect(),
        }),
      };
    }),
  },
}));

import {
  notificationService,
  invalidateTicketEmailSettingsCache,
} from "@/services/notificationService";

const llamadas = () => invoke.mock.calls.map(([nombre]) => nombre);

describe("notificationService · Web Push", () => {
  beforeEach(() => {
    // La configuración de correos se cachea 30 s: hay que limpiarla entre
    // pruebas para que cada una vea su propio escenario.
    invalidateTicketEmailSettingsCache();
    invoke.mockReset();
    insert.mockClear();
    profilesSelect.mockReset();
    emailSettingsSelect.mockReset();
    invoke.mockResolvedValue({ data: { success: true, sent: 1, total: 1 }, error: null });
    profilesSelect.mockResolvedValue({ data: [{ id: "admin-1" }, { id: "admin-2" }] });
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: true, envio_respuesta: true, envio_asignacion: true, envio_cierre: true },
      error: null,
    });
  });

  it("usa la Edge Function real y no la ruta /api/push-notifications", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await notificationService.notifyTicketCreated(
      "t1",
      "TCK-1",
      "autor-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Falla la impresora",
    );

    expect(llamadas()).toContain("send-push-notification");
    expect(fetchSpy).not.toHaveBeenCalled();

    const [, opciones] = invoke.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(opciones.body).toMatchObject({
      title: "🆕 Nuevo ticket: TCK-1",
      body: "Falla la impresora",
    });
    expect(opciones.body.userIds).toEqual(["admin-1", "admin-2"]);

    fetchSpy.mockRestore();
  });

  it("no rechaza si la función devuelve error (HTTP no-2xx)", async () => {
    invoke.mockResolvedValue({ data: null, error: { message: "Failed to fetch" } });
    profilesSelect.mockResolvedValue({ data: [{ id: "admin-1" }] });

    await expect(
      notificationService.notifyTicketCreated("t1", "TCK-1", "autor-1", "c@e.com", "C", "T"),
    ).resolves.toBeUndefined();
  });

  it("no rechaza si `success` es false con HTTP 200 (usuario sin suscripciones)", async () => {
    invoke.mockResolvedValue({ data: { success: false, sent: 0, total: 0 }, error: null });
    profilesSelect.mockResolvedValue({ data: [{ id: "admin-1" }] });

    await expect(
      notificationService.notifyTicketCreated("t1", "TCK-1", "autor-1", "c@e.com", "C", "T"),
    ).resolves.toBeUndefined();
  });

  it("avisa cuando hay suscripciones y ninguna entrega", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    invoke.mockResolvedValue({ data: { sent: 0, total: 2 }, error: null });

    await notificationService.notifyTicketAssigned("t1", "TCK-1", "tecnico-1");

    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Falló la entrega a 2"));
    warn.mockRestore();
  });

  it("no avisa cuando el usuario no tiene suscripciones", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    invoke.mockResolvedValue({ data: { sent: 0, total: 0 }, error: null });

    await notificationService.notifyTicketAssigned("t1", "TCK-1", "tecnico-1");

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("no rechaza si la invocación lanza", async () => {
    invoke.mockRejectedValue(new Error("network down"));
    profilesSelect.mockResolvedValue({ data: [{ id: "admin-1" }] });

    await expect(
      notificationService.notifyTicketCreated("t1", "TCK-1", "autor-1", "c@e.com", "C", "T"),
    ).resolves.toBeUndefined();
  });

  it("no envía push cuando no hay administradores (pero sí el correo al cliente)", async () => {
    profilesSelect.mockResolvedValue({ data: [] });

    await notificationService.notifyTicketCreated("t1", "TCK-1", "autor-1", "c@e.com", "C", "T");

    const nombres = llamadas();
    expect(nombres).not.toContain("send-push-notification");
    expect(nombres).toContain("send-ticket-email");
  });

  it("asigna el push al técnico aunque no haya correo de cliente", async () => {
    await notificationService.notifyTicketAssigned("t1", "TCK-1", "tecnico-1");

    const [, opciones] = invoke.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(opciones.body).toMatchObject({
      userId: "tecnico-1",
      title: "🎫 Ticket asignado: TCK-1",
    });
    expect(llamadas()).not.toContain("send-ticket-email");
  });

  it("envía el correo de asignación aunque falten nombre del contacto y del técnico", async () => {
    await notificationService.notifyTicketAssigned(
      "t1",
      "TCK-1",
      "tecnico-1",
      "cliente@ejemplo.com",
      undefined,
      "Falla la impresora",
      undefined,
    );

    const emailCall = invoke.mock.calls.find(
      ([nombre]) => nombre === "send-ticket-email",
    );
    expect(emailCall?.[1]).toMatchObject({
      body: {
        type: "ticket_assigned",
        to: "cliente@ejemplo.com",
        clientName: "",
        ticketNumber: "TCK-1",
        ticketTitle: "Falla la impresora",
        assignedTo: "Un técnico",
      },
    });
  });

  it("notifica el cambio de estado al técnico sin correo de cliente", async () => {
    await notificationService.notifyStatusChange(
      "t1",
      "TCK-1",
      "autor-1",
      "resuelto",
      undefined,
      undefined,
      "Título",
      "tecnico-1",
    );

    const [, opciones] = invoke.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(opciones.body).toMatchObject({
      userId: "tecnico-1",
      title: "Ticket: Resuelto",
      data: expect.objectContaining({ type: "ticket_status_changed", status: "resuelto" }),
    });
    // Sin correo de cliente no se intenta enviar email.
    expect(llamadas()).not.toContain("send-ticket-email");
  });

  it("notifica el comentario al autor del ticket sin correo de cliente", async () => {
    await notificationService.notifyCommentAdded(
      "t1",
      "TCK-1",
      "autor-1",
      "Técnico",
      undefined,
      undefined,
      "Título",
      "Ya quedó resuelto, favor de validar",
    );

    const [, opciones] = invoke.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(opciones.body).toMatchObject({
      userId: "autor-1",
      title: "💬 Nuevo comentario: TCK-1",
      data: expect.objectContaining({ type: "ticket_comment_added" }),
    });
    expect(llamadas()).not.toContain("send-ticket-email");
  });

  it("envía el correo de comentario aunque el ticket no tenga autor-usuario (correo entrante)", async () => {
    await notificationService.notifyCommentAdded(
      "t1",
      "TCK-000002",
      undefined,
      "Edgar Avalos",
      "cliente@ejemplo.com",
      "Plantería",
      "Título",
      "Buenas tardes",
      undefined,
      "autor-1",
    );

    expect(llamadas()).toContain("send-ticket-email");
    expect(llamadas()).not.toContain("send-push-notification");
    expect(insert).not.toHaveBeenCalled();
    const llamadaEmail = invoke.mock.calls.find(([nombre]) => nombre === "send-ticket-email");
    expect(llamadaEmail?.[1]).toMatchObject({
      body: {
        type: "comment_added",
        to: "cliente@ejemplo.com",
        actorUserId: "autor-1",
      },
    });
  });

  it("convierte el HTML del comentario en texto plano para el push", async () => {
    await notificationService.notifyCommentAdded(
      "t1",
      "TCK-1",
      "autor-1",
      "Técnico",
      undefined,
      undefined,
      "Título",
      "<p>Hola&nbsp;<strong>equipo</strong>,&nbsp;ya quedó</p>",
    );

    const [, opciones] = invoke.mock.calls[0] as [string, { body: { body: string } }];
    expect(opciones.body.body).toBe("Técnico: Hola equipo, ya quedó");
    expect(opciones.body.body).not.toContain("<");
  });

  it("no se auto-notifica el cierre de su propio ticket", async () => {
    // El mock de auth devuelve siempre "autor-1".
    await notificationService.notifyTicketClosed(
      "t1",
      "TCK-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "Cierre",
      undefined,
      "autor-1",
    );

    expect(llamadas()).not.toContain("send-push-notification");
    expect(llamadas()).toContain("send-ticket-email");
  });

  it("notifica el cierre al autor del ticket sin correo de cliente", async () => {
    await notificationService.notifyTicketClosed(
      "t1",
      "TCK-1",
      undefined,
      undefined,
      "Título",
      "Se cierra por duplicado",
      undefined,
      "autor-2",
    );

    const [, opciones] = invoke.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(opciones.body).toMatchObject({
      userId: "autor-2",
      title: "✅ Ticket cerrado: TCK-1",
      data: expect.objectContaining({ type: "ticket_closed" }),
    });
    expect(llamadas()).not.toContain("send-ticket-email");
  });

  it("mantiene el correo al cliente cuando sí existe", async () => {
    await notificationService.notifyStatusChange(
      "t1",
      "TCK-1",
      "autor-1",
      "cerrado",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "tecnico-1",
    );

    expect(llamadas()).toContain("send-push-notification");
    expect(llamadas()).toContain("send-ticket-email");
  });

  it("envía el cierre como correo de cierre, no como cambio de estado", async () => {
    await notificationService.notifyStatusChange(
      "t1",
      "TCK-1",
      "autor-1",
      "cerrado",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "tecnico-1",
    );

    const emailCall = invoke.mock.calls.find(([nombre, opciones]) =>
      nombre === "send-ticket-email" &&
      (opciones as { body?: { type?: string } })?.body?.type,
    );
    expect(emailCall?.[1]).toMatchObject({
      body: { type: "ticket_closed", ticketNumber: "TCK-1" },
    });
  });

  it("en modo masivo (skipEmail) empuja a administradores pero no envía correo", async () => {
    await notificationService.notifyTicketCreated(
      "t1",
      "TCK-1",
      "autor-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      { skipEmail: true },
    );

    expect(llamadas()).toContain("send-push-notification");
    expect(llamadas()).not.toContain("send-ticket-email");
  });
});

/**
 * Owner/admin puede desactivar por separado el correo de recepción, el de
 * respuesta y el de cierre desde Configuración → Correos de tickets.
 *
 * El push y las notificaciones internas no dependen de los correos: se
 * siguen mandando aunque el correo esté desactivado.
 */
describe("notificationService · correos de tickets desactivables", () => {
  beforeEach(() => {
    // La configuración de correos se cachea 30 s: hay que limpiarla entre
    // pruebas para que cada una vea su propio escenario.
    invalidateTicketEmailSettingsCache();
    invoke.mockReset();
    insert.mockClear();
    profilesSelect.mockReset();
    emailSettingsSelect.mockReset();
    invoke.mockResolvedValue({ data: { success: true, sent: 1, total: 1 }, error: null });
    profilesSelect.mockResolvedValue({ data: [{ id: "admin-1" }] });
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: true, envio_respuesta: true, envio_asignacion: true, envio_cierre: true },
      error: null,
    });
  });

  it("no envía el correo de recepción si está desactivado, pero sí el push", async () => {
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: false, envio_respuesta: true, envio_asignacion: true, envio_cierre: true },
      error: null,
    });

    await notificationService.notifyTicketCreated(
      "t1",
      "TCK-1",
      "autor-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
    );

    expect(llamadas()).toContain("send-push-notification");
    expect(llamadas()).not.toContain("send-ticket-email");
  });

  it("no envía el correo de respuesta si está desactivado", async () => {
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: true, envio_respuesta: false, envio_asignacion: true, envio_cierre: true },
      error: null,
    });

    await notificationService.notifyCommentAdded(
      "t1",
      "TCK-1",
      "autor-1",
      "Técnico",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "Comentario",
    );

    expect(llamadas()).not.toContain("send-ticket-email");
    // El push al autor del ticket no depende del correo.
    expect(llamadas()).toContain("send-push-notification");
  });

  it("no envía el correo de asignación si está desactivado, pero sí el push", async () => {
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: true, envio_respuesta: true, envio_asignacion: false, envio_cierre: true },
      error: null,
    });

    await notificationService.notifyTicketAssigned(
      "t1",
      "TCK-1",
      "tecnico-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "Técnico",
    );

    expect(llamadas()).not.toContain("send-ticket-email");
    expect(llamadas()).toContain("send-push-notification");
  });

  it("envía el correo de asignación aunque respuesta esté desactivada", async () => {
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: true, envio_respuesta: false, envio_asignacion: true, envio_cierre: true },
      error: null,
    });

    await notificationService.notifyTicketAssigned(
      "t1",
      "TCK-1",
      "tecnico-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "Técnico",
    );

    expect(llamadas()).toContain("send-ticket-email");
  });

  it("no envía el correo de cierre si está desactivado", async () => {
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: true, envio_respuesta: true, envio_asignacion: true, envio_cierre: false },
      error: null,
    });

    await notificationService.notifyTicketClosed(
      "t1",
      "TCK-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "Cierre",
    );

    expect(llamadas()).not.toContain("send-ticket-email");
  });

  it("desactivar una categoría no afecta a las otras", async () => {
    emailSettingsSelect.mockResolvedValue({
      data: { envio_recepcion: false, envio_respuesta: true, envio_asignacion: true, envio_cierre: true },
      error: null,
    });

    await notificationService.notifyCommentAdded(
      "t1",
      "TCK-1",
      "autor-1",
      "Técnico",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
      "Comentario",
    );

    expect(llamadas()).toContain("send-ticket-email");
  });

  it("envía el correo si la configuración no se puede leer (fail-open)", async () => {
    emailSettingsSelect.mockResolvedValue({ data: null, error: { message: "sin tabla" } });

    await notificationService.notifyTicketCreated(
      "t1",
      "TCK-1",
      "autor-1",
      "cliente@ejemplo.com",
      "Cliente",
      "Título",
    );

    expect(llamadas()).toContain("send-ticket-email");
  });
});

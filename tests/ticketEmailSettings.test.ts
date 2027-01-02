/**
 * Tests de la política de envío de correos de tickets.
 *
 * Dos piezas con la misma lógica que deben coincidir:
 *  - `supabase/functions/_shared/ticket-email-settings.ts` (Deno, servidor).
 *  - `src/services/ticketEmailSettingsService.ts` (navegador).
 *
 * La Edge Function `send-ticket-email` es el control autoritativo: si una
 * categoría está desactivada, el correo no sale aunque el cliente intente
 * enviarlo.
 */
import { describe, it, expect } from "vite-plus/test";
import {
  CONFIGURACION_CORREOS_TICKET_POR_DEFECTO,
  categoriaDeTipoCorreo,
  estaHabilitadoEnvioCorreo,
  permiteEnvioCorreo,
} from "../supabase/functions/_shared/ticket-email-settings.ts";
import {
  categoriaDeTipoCorreo as categoriaFrontend,
  estaHabilitadoEnvioCorreo as habilitoFrontend,
} from "../src/services/ticketEmailSettingsService";

describe("política de envío de correos de tickets", () => {
  it("mapea cada tipo de correo a su categoría", () => {
    expect(categoriaDeTipoCorreo("ticket_created")).toBe("recepcion");
    expect(categoriaDeTipoCorreo("comment_added")).toBe("respuesta");
    expect(categoriaDeTipoCorreo("status_changed")).toBe("respuesta");
    expect(categoriaDeTipoCorreo("ticket_assigned")).toBe("asignacion");
    expect(categoriaDeTipoCorreo("agent_ticket_assigned")).toBe("asignacion_agente");
    expect(categoriaDeTipoCorreo("ticket_closed")).toBe("cierre");
  });

  it("no filtra los tipos que no son correos de ticket", () => {
    expect(categoriaDeTipoCorreo("transfer_notification")).toBeNull();
    expect(categoriaDeTipoCorreo(undefined)).toBeNull();
    expect(categoriaDeTipoCorreo(null)).toBeNull();
    expect(
      permiteEnvioCorreo(
        {
          envio_recepcion: false,
          envio_respuesta: false,
          envio_asignacion: false,
          envio_asignacion_agente: false,
          envio_cierre: false,
        },
        "transfer_notification",
      ),
    ).toBe(true);
  });

  it("permite todo con la configuración por defecto", () => {
    const config = CONFIGURACION_CORREOS_TICKET_POR_DEFECTO;
    expect(config).toEqual({
      envio_recepcion: true,
      envio_respuesta: true,
      envio_asignacion: true,
      envio_asignacion_agente: true,
      envio_cierre: true,
    });
    expect(permiteEnvioCorreo(config, "ticket_created")).toBe(true);
    expect(permiteEnvioCorreo(config, "comment_added")).toBe(true);
    expect(permiteEnvioCorreo(config, "ticket_assigned")).toBe(true);
    expect(permiteEnvioCorreo(config, "agent_ticket_assigned")).toBe(true);
    expect(permiteEnvioCorreo(config, "ticket_closed")).toBe(true);
  });

  it("desactiva cada categoría de forma independiente", () => {
    const soloRecepcion = {
      envio_recepcion: true,
      envio_respuesta: false,
      envio_asignacion: false,
      envio_asignacion_agente: false,
      envio_cierre: false,
    };
    expect(permiteEnvioCorreo(soloRecepcion, "ticket_created")).toBe(true);
    expect(permiteEnvioCorreo(soloRecepcion, "comment_added")).toBe(false);
    expect(permiteEnvioCorreo(soloRecepcion, "status_changed")).toBe(false);
    expect(permiteEnvioCorreo(soloRecepcion, "ticket_assigned")).toBe(false);
    expect(permiteEnvioCorreo(soloRecepcion, "agent_ticket_assigned")).toBe(false);
    expect(permiteEnvioCorreo(soloRecepcion, "ticket_closed")).toBe(false);
  });

  it("desactiva solo el cierre sin afectar los demás", () => {
    const sinCierre = {
      envio_recepcion: true,
      envio_respuesta: true,
      envio_asignacion: true,
      envio_asignacion_agente: true,
      envio_cierre: false,
    };
    expect(permiteEnvioCorreo(sinCierre, "ticket_created")).toBe(true);
    expect(permiteEnvioCorreo(sinCierre, "comment_added")).toBe(true);
    expect(permiteEnvioCorreo(sinCierre, "ticket_assigned")).toBe(true);
    expect(permiteEnvioCorreo(sinCierre, "agent_ticket_assigned")).toBe(true);
    expect(permiteEnvioCorreo(sinCierre, "ticket_closed")).toBe(false);
  });

  it("desactiva solo la asignación sin afectar respuestas ni los demás", () => {
    const sinAsignacion = {
      envio_recepcion: true,
      envio_respuesta: true,
      envio_asignacion: false,
      envio_asignacion_agente: true,
      envio_cierre: true,
    };
    expect(permiteEnvioCorreo(sinAsignacion, "ticket_created")).toBe(true);
    expect(permiteEnvioCorreo(sinAsignacion, "comment_added")).toBe(true);
    expect(permiteEnvioCorreo(sinAsignacion, "status_changed")).toBe(true);
    expect(permiteEnvioCorreo(sinAsignacion, "ticket_assigned")).toBe(false);
    expect(permiteEnvioCorreo(sinAsignacion, "agent_ticket_assigned")).toBe(true);
    expect(permiteEnvioCorreo(sinAsignacion, "ticket_closed")).toBe(true);
  });

  it("desactiva solo el correo al agente sin afectar los demás", () => {
    const sinAsignacionAgente = {
      envio_recepcion: true,
      envio_respuesta: true,
      envio_asignacion: true,
      envio_asignacion_agente: false,
      envio_cierre: true,
    };
    expect(permiteEnvioCorreo(sinAsignacionAgente, "ticket_created")).toBe(true);
    expect(permiteEnvioCorreo(sinAsignacionAgente, "ticket_assigned")).toBe(true);
    expect(permiteEnvioCorreo(sinAsignacionAgente, "ticket_closed")).toBe(true);
    expect(permiteEnvioCorreo(sinAsignacionAgente, "agent_ticket_assigned")).toBe(false);
  });

  it("desactiva solo las respuestas sin afectar la asignación", () => {
    const sinRespuesta = {
      envio_recepcion: true,
      envio_respuesta: false,
      envio_asignacion: true,
      envio_asignacion_agente: true,
      envio_cierre: true,
    };
    expect(permiteEnvioCorreo(sinRespuesta, "comment_added")).toBe(false);
    expect(permiteEnvioCorreo(sinRespuesta, "status_changed")).toBe(false);
    expect(permiteEnvioCorreo(sinRespuesta, "ticket_assigned")).toBe(true);
    expect(permiteEnvioCorreo(sinRespuesta, "agent_ticket_assigned")).toBe(true);
  });

  it("fail-open: sin configuración legible se permite el envío", () => {
    expect(permiteEnvioCorreo(null, "ticket_created")).toBe(true);
    expect(permiteEnvioCorreo(undefined, "ticket_closed")).toBe(true);
    expect(estaHabilitadoEnvioCorreo(null, "recepcion")).toBe(true);
  });

  it("el servidor y el navegador aplican la misma política", () => {
    const casos: {
      envio_recepcion: boolean;
      envio_respuesta: boolean;
      envio_asignacion: boolean;
      envio_asignacion_agente: boolean;
      envio_cierre: boolean;
    }[] = [
      { envio_recepcion: true, envio_respuesta: true, envio_asignacion: true, envio_asignacion_agente: true, envio_cierre: true },
      { envio_recepcion: false, envio_respuesta: true, envio_asignacion: true, envio_asignacion_agente: true, envio_cierre: true },
      { envio_recepcion: true, envio_respuesta: false, envio_asignacion: true, envio_asignacion_agente: true, envio_cierre: true },
      { envio_recepcion: true, envio_respuesta: true, envio_asignacion: false, envio_asignacion_agente: true, envio_cierre: true },
      { envio_recepcion: true, envio_respuesta: true, envio_asignacion: true, envio_asignacion_agente: false, envio_cierre: true },
      { envio_recepcion: true, envio_respuesta: true, envio_asignacion: true, envio_asignacion_agente: true, envio_cierre: false },
      { envio_recepcion: false, envio_respuesta: false, envio_asignacion: false, envio_asignacion_agente: false, envio_cierre: false },
    ];
    const tipos = [
      "ticket_created",
      "comment_added",
      "status_changed",
      "ticket_assigned",
      "agent_ticket_assigned",
      "ticket_closed",
    ];

    for (const config of casos) {
      for (const tipo of tipos) {
        expect(habilitoFrontend(config, categoriaFrontend(tipo)!)).toBe(
          estaHabilitadoEnvioCorreo(config, categoriaDeTipoCorreo(tipo)!),
        );
      }
    }
  });
});

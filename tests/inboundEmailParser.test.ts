import { describe, expect, it } from "vite-plus/test";
import { parseInboundEmailComment } from "../src/utils/inboundEmail.ts";
import { cleanInboundEmailBody } from "../supabase/functions/_shared/inbound-email.ts";

describe("parseInboundEmailComment", () => {
  it("limpia comentarios HTML, entidades y prefijo, y separa el hilo citado", () => {
    const raw = `**Respuesta por correo de:** cliente@ejemplo.com\n\nHola, ¿ya revisaron &lt;esto&gt; &amp; lo dem\u00e1s?<!-- oculto -->\n\nEl lun, 30 dic 2026 a las 10:00, Soporte Komanda <soporte@komanda.mx> escribió:\n> mensaje anterior\n\n<!-- email_id:abc -->`;

    const parsed = parseInboundEmailComment(raw);

    expect(parsed.senderEmail).toBe("cliente@ejemplo.com");
    expect(parsed.newReply).toContain("Hola, ¿ya revisaron <esto> & lo demás?");
    expect(parsed.newReply).not.toContain("Respuesta por correo de:");
    expect(parsed.newReply).not.toContain("mensaje anterior");
    expect(parsed.quotedHistory).toContain("El lun, 30 dic 2026");
    expect(parsed.quotedHistory).toContain("mensaje anterior");
    expect(parsed.quotedHistory).not.toContain("email_id");
  });

  it("detecta encabezados en inglés y bloques de Soporte Komanda", () => {
    const english = parseInboundEmailComment(
      `**Respuesta por correo de:** cliente@ejemplo.com\n\nThanks!\n\nOn Tue, Dec 30, 2026 at 10:00 AM Soporte Komanda <soporte@komanda.mx> wrote:\n> original`,
    );
    expect(english.newReply).toBe("Thanks!");
    expect(english.quotedHistory).toContain("On Tue, Dec 30, 2026");

    const outlook = parseInboundEmailComment(
      `**Respuesta por correo de:** cliente@ejemplo.com\n\nRespuesta nueva\n\nDe: Soporte Komanda <soporte@komanda.mx>\nEnviado: martes\nAsunto: Re: TCK-000001`,
    );
    expect(outlook.newReply).toBe("Respuesta nueva");
    expect(outlook.quotedHistory).toContain("De: Soporte Komanda");
  });

  it("funciona sin historial citado", () => {
    const parsed = parseInboundEmailComment(
      `**Respuesta por correo de:** cliente@ejemplo.com\n\nSolo una respuesta breve`,
    );
    expect(parsed.newReply).toBe("Solo una respuesta breve");
    expect(parsed.quotedHistory).toBe("");
  });
});

describe("cleanInboundEmailBody (utilidad compartida)", () => {
  it("devuelve email_id, cleanReply y quotedText separados del cuerpo visible", () => {
    const raw = `**Respuesta por correo de:** cliente@ejemplo.com

Hola &lt;equipo&gt;, sigo con el problema &amp; necesito apoyo.&nbsp;

--
Cliente

---------- Mensaje original ----------
Asunto: Re: TCK-000025

<!-- email_id:abc123 -->`;
    const result = cleanInboundEmailBody(raw);

    expect(Object.keys(result).sort()).toEqual(["cleanReply", "emailId", "quotedText"]);
    expect(result.emailId).toBe("abc123");
    expect(result.cleanReply).toBe("Hola <equipo>, sigo con el problema & necesito apoyo.");
    expect(result.cleanReply).not.toContain("email_id");
    expect(result.cleanReply).not.toContain("Mensaje original");
    expect(result.quotedText).toContain("Mensaje original");
    expect(result.quotedText).toContain("Asunto: Re: TCK-000025");
  });

  it("detecta bloques de notificación propios y respuestas en inglés", () => {
    const propio = cleanInboundEmailBody(
      `**Respuesta por correo de:** cliente@ejemplo.com\n\nQuedo atento.\n\nSoporte Komanda\nVer ticket completo Ir al Portal`,
    );
    expect(propio.cleanReply).toBe("Quedo atento.");
    expect(propio.quotedText).toContain("Soporte Komanda");
    expect(propio.quotedText).toContain("Ver ticket completo Ir al Portal");

    const ingles = cleanInboundEmailBody(
      `**Respuesta por correo de:** cliente@ejemplo.com\n\nThanks!\n\nOn Tue, Dec 30, 2026 at 10:00 AM Soporte <soporte@komanda.mx> wrote:\n> previous`,
    );
    expect(ingles.cleanReply).toBe("Thanks!");
    expect(ingles.quotedText).toContain("On Tue, Dec 30, 2026");
  });
});

describe("marcadores adicionales de notificación Komanda", () => {
  it("corta exactamente antes de 'Edgar Avalos comentó tu ticket'", () => {
    const raw =
      "**Respuesta por correo de:** cliente@ejemplo.com\n\nSi claro, seria de este por favor... Edgar Avalos comentó tu ticket TCK-000040 para agregar información.";
    const result = cleanInboundEmailBody(raw);
    expect(result.cleanReply).toBe("Si claro, seria de este por favor...");
    expect(result.quotedText?.startsWith("Edgar Avalos comentó tu ticket TCK-000040")).toBe(true);
  });

  it("corta bloques Komanda - Soporte y la línea de respuesta", () => {
    const komanda = cleanInboundEmailBody(
      "**Respuesta por correo de:** cliente@ejemplo.com\n\nGracias.\n\nKomanda - Soporte Nuevo comentario\nTexto citado",
    );
    expect(komanda.cleanReply).toBe("Gracias.");
    expect(komanda.quotedText).toContain("Komanda - Soporte Nuevo comentario");

    const responder = cleanInboundEmailBody(
      "**Respuesta por correo de:** cliente@ejemplo.com\n\nListo.\n\n-- Por favor responda sobre esta línea --\nhistorial",
    );
    expect(responder.cleanReply).toBe("Listo.");
    expect(responder.quotedText).toContain("-- Por favor responda sobre esta línea --");
  });
});

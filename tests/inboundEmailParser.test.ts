import { describe, expect, it } from "vite-plus/test";
import { parseInboundEmailComment } from "../src/utils/inboundEmail.ts";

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

import { describe, expect, it } from "vite-plus/test";
import { parseImapEmail } from "../supabase/functions/_shared/imap-mime";

/**
 * P0.2 — Regresión del hallazgo H-04: el parser lowercasedaba TODO el header
 * Content-Type, incluido el VALOR de boundary, que es case-sensitive (RFC 2046).
 * Un multipart con boundary de mayúsculas y minúsculas mezcladas (típico de
 * Outlook/Gmail) perdía silenciosamente el cuerpo y los adjuntos.
 */

const enc = (texto: string) => new TextEncoder().encode(texto);

const PDF_B64 = "JVBERi0xLjQ="; // "%PDF-1.4"

describe("IMAP MIME — boundary case-sensitive (hallazgo H-04)", () => {
  it("parsea el cuerpo de un multipart con boundary de mayúsculas", () => {
    const eml = [
      "From: a@b.test",
      "To: soporte@lab-p02.test",
      "Subject: boundary con mayusculas",
      'Content-Type: multipart/alternative; boundary="AbC-123_XyZ"',
      "",
      "--AbC-123_XyZ",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "cuerpo visible",
      "--AbC-123_XyZ--",
      "",
    ].join("\r\n");
    const parsed = parseImapEmail(enc(eml));
    expect(parsed.textBody).toBe("cuerpo visible");
  });

  it("conserva los adjuntos de un multipart con boundary de mayúsculas", () => {
    const eml = [
      "From: a@b.test",
      "To: soporte@lab-p02.test",
      "Subject: adjunto con boundary mixto",
      'Content-Type: multipart/mixed; boundary="LIMITE-P02"',
      "",
      "--LIMITE-P02",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "cuerpo",
      "--LIMITE-P02",
      'Content-Type: application/pdf; name="reporte.pdf"',
      'Content-Disposition: attachment; filename="reporte.pdf"',
      "Content-Transfer-Encoding: base64",
      "",
      PDF_B64,
      "",
      "--LIMITE-P02--",
      "",
    ].join("\r\n");
    const parsed = parseImapEmail(enc(eml));
    expect(parsed.attachments.length).toBe(1);
    expect(parsed.attachments[0].fileName).toBe("reporte.pdf");
    expect(parsed.attachments[0].contentType).toBe("application/pdf");
  });

  it("un boundary de solo minúsculas sigue funcionando (regresión)", () => {
    const eml = [
      "From: a@b.test",
      'Content-Type: multipart/mixed; boundary="xyz"',
      "",
      "--xyz",
      "Content-Type: text/plain",
      "",
      "cuerpo",
      "--xyz--",
      "",
    ].join("\r\n");
    const parsed = parseImapEmail(enc(eml));
    expect(parsed.textBody).toBe("cuerpo");
  });
});

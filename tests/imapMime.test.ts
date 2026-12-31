import { describe, expect, it } from "vite-plus/test";
import { parseImapEmail, sanitizeInboundHtml } from "../supabase/functions/_shared/imap-mime";
import { hasExpectedSignature, sanitizeAttachmentName } from "../supabase/functions/_shared/imap-limits";

function bytes(value: string): Uint8Array {
  return new TextEncoder().encode(value);
}

describe("parser MIME IMAP", () => {
  it("extrae encabezados, texto, HTML y Message-ID", () => {
    const raw = [
      "From: Ana Pérez <ana@example.com>",
      "To: soporte@komanda.mx",
      "Subject: =?UTF-8?B?U29saWNpdHVkIGRlIHNv cG9ydGU=?=",
      "Message-ID: <abc@example.com>",
      "Date: Tue, 23 Dec 2026 12:00:00 +0000",
      "Content-Type: multipart/alternative; boundary=\"b\"",
      "",
      "--b",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Necesito ayuda.",
      "--b",
      "Content-Type: text/html; charset=utf-8",
      "",
      "<p>Necesito <strong>ayuda</strong>.</p>",
      "--b--",
      "",
    ].join("\r\n").replace("U29saWN0IGRlIHNv cG9ydGU=", "U29saWNpdHVkIGRlIHNvcG9ydGU=");

    const parsed = parseImapEmail(bytes(raw));
    expect(parsed.senderEmail).toBe("ana@example.com");
    expect(parsed.messageId).toBe("<abc@example.com>");
    expect(parsed.subject).toBe("Solicitud de soporte");
    expect(parsed.textBody).toContain("Necesito ayuda");
    expect(parsed.htmlBody).toContain("<strong>ayuda</strong>");
  });

  it("extrae In-Reply-To y todas las referencias para threading inequívoco", () => {
    const raw = [
      "From: ana@example.com",
      "Subject: Respuesta",
      "Message-ID: <reply@example.com>",
      "In-Reply-To: <parent@example.com>",
      "References: <root@example.com> <parent@example.com>",
      "",
      "Respuesta.",
    ].join("\r\n");

    const parsed = parseImapEmail(bytes(raw));
    expect(parsed.inReplyTo).toBe("<parent@example.com>");
    expect(parsed.references).toEqual(["<root@example.com>", "<parent@example.com>"]);
  });

  it("extrae adjuntos permitidos y rechaza extensiones ejecutables", () => {
    const pdf = btoa("%PDF-1.7\ncontenido");
    const raw = [
      "From: ana@example.com",
      "Subject: Archivos",
      "Content-Type: multipart/mixed; boundary=x",
      "",
      "--x",
      "Content-Type: text/plain",
      "",
      "Adjunto.",
      "--x",
      "Content-Type: application/pdf; name=\"evidencia.pdf\"",
      "Content-Disposition: attachment; filename=\"evidencia.pdf\"",
      "Content-Transfer-Encoding: base64",
      "",
      pdf,
      "--x",
      "Content-Type: application/octet-stream; name=\"malware.exe\"",
      "Content-Disposition: attachment; filename=\"malware.exe\"",
      "Content-Transfer-Encoding: base64",
      "",
      btoa("MZ"),
      "--x--",
      "",
    ].join("\r\n");

    const parsed = parseImapEmail(bytes(raw));
    expect(parsed.attachments).toHaveLength(1);
    expect(parsed.attachments[0].fileName).toBe("evidencia.pdf");
    expect(parsed.attachments[0].contentType).toBe("application/pdf");
  });

  it("normaliza nombres y comprueba firmas MIME básicas", () => {
    expect(sanitizeAttachmentName("../../foto?.png")).toBe(".._.._foto_.png");
    expect(hasExpectedSignature("application/pdf", bytes("%PDF-1.4"))).toBe(true);
    expect(hasExpectedSignature("application/pdf", bytes("texto"))).toBe(false);
    expect(sanitizeInboundHtml('<script>alert(1)</script><p onclick="x">ok</p>')).toBe("<p>ok</p>");
  });
});

describe("encoding de acentos en correos IMAP", () => {
  function bytesLatin1(value: string): Uint8Array {
    return Uint8Array.from(Array.from(value), (ch) => ch.charCodeAt(0) & 0xff);
  }

  it("decodifica windows-1252 y cae a windows-1252 si UTF-8 trae reemplazo", () => {
    const body = "Buenos días, Podrían ayudarme con el acceso.";
    const mimeCp = [
      "From: ana@example.com",
      "Subject: Soporte",
      "Content-Type: text/plain; charset=windows-1252",
      "",
      body,
    ].join("\r\n");
    const parsedCp = parseImapEmail(bytesLatin1(mimeCp));
    expect(parsedCp.textBody).toContain("Buenos días, Podrían ayudarme con el acceso.");

    const mimeMalEtiquetado = [
      "From: ana@example.com",
      "Subject: Soporte",
      "Content-Type: text/plain; charset=utf-8",
      "",
      body,
    ].join("\r\n");
    const parsedFallback = parseImapEmail(bytesLatin1(mimeMalEtiquetado));
    expect(parsedFallback.textBody).toContain("Buenos días, Podrían ayudarme con el acceso.");
  });

  it("usa el charset del encoded-word del asunto", () => {
    const raw = [
      "From: ana@example.com",
      "Subject: =?windows-1252?Q?Buenos_d=EDas?=",
      "",
      "Hola.",
    ].join("\r\n");
    const parsed = parseImapEmail(new TextEncoder().encode(raw));
    expect(parsed.subject).toBe("Buenos días");
  });

  it("tolera un header Date inválido sin tumbar la ejecución", () => {
    const raw = [
      "From: ana@example.com",
      "Subject: Fecha inválida",
      "Date: no-es-una-fecha",
      "Content-Type: text/plain",
      "",
      "Contenido válido.",
    ].join("\r\n");
    const parsed = parseImapEmail(bytes(raw));
    expect(parsed.messageDate).toBeNull();
    expect(parsed.textBody).toContain("Contenido válido.");
  });
});

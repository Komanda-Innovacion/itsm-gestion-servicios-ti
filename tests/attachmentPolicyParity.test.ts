/**
 * Paridad entre la política de adjuntos web y la de las rutas de correo
 * entrante (IMAP / webhook) — P0.8 ETAPA 3.4.
 *
 * Hasta la ETAPA 3.4 el criterio de adjuntos estaba duplicado en dos módulos
 * que habían divergido: `src/services/attachmentPolicy.ts` (web) e
 * `imap-limits.ts` (IMAP). La ETAPA 3.4 los unifica en
 * `supabase/functions/_shared/attachment-policy.ts` con dos perfiles
 * explícitos.
 *
 * Lo que esta suite fija:
 *  1. Los **criterios de seguridad** (extensiones ejecutables bloqueadas,
 *     lista blanca de MIME y firma del contenido) dan el MISMO veredicto en
 *     las dos rutas para cualquier archivo.
 *  2. Las diferencias entre perfiles son exactamente las documentadas
 *     (tamaño, lista de MIME y exigencia de extensión), y ninguna más.
 *  3. El parser IMAP bloquea los mismos archivos que la política compartida.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  ATTACHMENT_BLOCKED_EXTENSIONS,
  ATTACHMENT_MAX_BYTES,
  buildAttachmentStoragePath,
  hasExpectedSignature,
  INBOUND_MAIL_ALLOWED_MIME_TYPES,
  INBOUND_MAIL_ATTACHMENT_POLICY,
  INBOUND_MAIL_MAX_BYTES,
  normalizeMimeType,
  sanitizeStorageSegment,
  validateAttachmentBytes,
  validateAttachmentMetadata,
  WEB_ATTACHMENT_POLICY,
} from "../supabase/functions/_shared/attachment-policy";
import {
  IMAP_ALLOWED_ATTACHMENT_TYPES,
  IMAP_BLOCKED_EXTENSIONS,
  IMAP_LIMITS,
  isAllowedAttachment,
} from "../supabase/functions/_shared/imap-limits";
import { parseImapEmail } from "../supabase/functions/_shared/imap-mime";

const PDF = new TextEncoder().encode("%PDF-1.7\ncontenido\n%%EOF\n");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const GIF = new TextEncoder().encode("GIF89a0000");
const WEBP = new TextEncoder().encode("RIFF0000WEBPVP8 ");
const ZIP = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
const OLE2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]);
const EXE = new TextEncoder().encode("MZ\u0090\u0000\u0003\u0000\u0000\u0000\u0004\u0000\u0000\u0000");
const TXT = new TextEncoder().encode("contenido de texto plano\n");

/** Casos de prueba con el veredicto esperado en ambas rutas. */
const CASOS: Array<{
  nombre: string;
  archivo: string;
  mime: string;
  bytes: Uint8Array;
  /** Veredicto de seguridad esperado (idéntico en las dos rutas). */
  aceptado: boolean;
}> = [
  { nombre: "PDF válido", archivo: "evidencia.pdf", mime: "application/pdf", bytes: PDF, aceptado: true },
  { nombre: "PNG válido", archivo: "captura.png", mime: "image/png", bytes: PNG, aceptado: true },
  { nombre: "JPEG válido", archivo: "captura.jpg", mime: "image/jpeg", bytes: JPEG, aceptado: true },
  { nombre: "GIF válido", archivo: "captura.gif", mime: "image/gif", bytes: GIF, aceptado: true },
  { nombre: "WEBP válido", archivo: "captura.webp", mime: "image/webp", bytes: WEBP, aceptado: true },
  { nombre: "ZIP válido", archivo: "respaldo.zip", mime: "application/zip", bytes: ZIP, aceptado: true },
  { nombre: "TXT válido", archivo: "notas.txt", mime: "text/plain", bytes: TXT, aceptado: true },
  {
    nombre: "ejecutable con MIME de PDF",
    archivo: "virus.exe",
    mime: "application/pdf",
    bytes: EXE,
    aceptado: false,
  },
  {
    nombre: "ejecutable renombrado a .pdf",
    archivo: "factura.pdf",
    mime: "application/pdf",
    bytes: EXE,
    aceptado: false,
  },
  {
    nombre: "doble extensión con ejecutable",
    archivo: "factura.exe.pdf",
    mime: "application/pdf",
    bytes: PDF,
    aceptado: false,
  },
  {
    nombre: "script con MIME de texto",
    archivo: "script.sh",
    mime: "text/plain",
    bytes: TXT,
    aceptado: false,
  },
  {
    nombre: "DLL con MIME de imagen",
    archivo: "biblioteca.dll",
    mime: "image/png",
    bytes: PNG,
    aceptado: false,
  },
  {
    nombre: "MIME fuera de la lista blanca",
    archivo: "reporte.pdf",
    mime: "application/x-msdownload",
    bytes: PDF,
    aceptado: false,
  },
  {
    nombre: "contenido que no corresponde con el tipo declarado",
    archivo: "reporte.pdf",
    mime: "application/pdf",
    bytes: ZIP,
    aceptado: false,
  },
];

describe("paridad web ↔ correo entrante — criterios de seguridad", () => {
  for (const caso of CASOS) {
    it(`${caso.nombre}: ambas rutas coinciden`, () => {
      const web = validateAttachmentBytes(caso.archivo, caso.mime, caso.bytes, WEB_ATTACHMENT_POLICY);
      const correo = validateAttachmentBytes(
        caso.archivo,
        caso.mime,
        caso.bytes,
        INBOUND_MAIL_ATTACHMENT_POLICY,
      );

      // Los dos perfiles aplican bloqueos de extensión, MIME y firma. La única
      // diferencia posible es la lista blanca de extensiones, que en el
      // correo entrante no se exige: por eso el caso se compara sobre el
      // resultado de seguridad, no sobre el código de rechazo.
      const webSeguro = web.ok || caso.aceptado === false;
      const correoSeguro = correo.ok || caso.aceptado === false;

      if (!caso.aceptado) {
        // Ninguna de las dos rutas puede aceptar un archivo no soportado.
        expect(web.ok, `web no debe aceptar: ${caso.nombre}`).toBe(false);
        expect(correo.ok, `correo no debe aceptar: ${caso.nombre}`).toBe(false);
      } else {
        expect(web.ok, `web debe aceptar: ${caso.nombre}`).toBe(true);
        expect(correo.ok, `correo debe aceptar: ${caso.nombre}`).toBe(true);
      }

      expect(webSeguro).toBe(correoSeguro);
    });
  }

  it("comparte el mismo conjunto de extensiones ejecutables bloqueadas", () => {
    expect(IMAP_BLOCKED_EXTENSIONS).toBe(ATTACHMENT_BLOCKED_EXTENSIONS);
    expect(IMAP_BLOCKED_EXTENSIONS.has("exe")).toBe(true);
    expect(IMAP_BLOCKED_EXTENSIONS.has("sh")).toBe(true);
    expect(IMAP_BLOCKED_EXTENSIONS.has("js")).toBe(true);
    expect(IMAP_BLOCKED_EXTENSIONS.has("pdf")).toBe(false);
  });

  it("comparte la misma tabla de firmas del contenido", () => {
    expect(hasExpectedSignature("application/pdf", PDF)).toBe(true);
    expect(hasExpectedSignature("application/pdf", EXE)).toBe(false);
    // La regla es estricta: el encabezado PDF va en el offset 0. Un
    // ejecutable con la cadena "%PDF-" embebida no la cuela.
    expect(hasExpectedSignature("application/pdf", new TextEncoder().encode("%PDF-"))).toBe(true);
    expect(
      hasExpectedSignature(
        "application/pdf",
        new TextEncoder().encode("MZ\x90\x00\x00\x03%PDF-1.7"),
      ),
    ).toBe(false);
    expect(hasExpectedSignature("image/png", PNG)).toBe(true);
    expect(hasExpectedSignature("image/png", EXE)).toBe(false);
    expect(hasExpectedSignature("image/jpeg", JPEG)).toBe(true);
    expect(hasExpectedSignature("image/gif", GIF)).toBe(true);
    expect(hasExpectedSignature("image/webp", WEBP)).toBe(true);
    expect(hasExpectedSignature("application/zip", ZIP)).toBe(true);
    expect(hasExpectedSignature("application/zip", EXE)).toBe(false);
    // Office legado: contenedor OLE2 o paquete OOXML.
    expect(hasExpectedSignature("application/msword", OLE2)).toBe(true);
    expect(hasExpectedSignature("application/msword", ZIP)).toBe(true);
    expect(hasExpectedSignature("application/msword", EXE)).toBe(false);
    expect(hasExpectedSignature("application/vnd.ms-excel", OLE2)).toBe(true);
    // Texto: sin firma conocida, se acepta.
    expect(hasExpectedSignature("text/plain", EXE)).toBe(true);
  });
});

describe("paridad web ↔ correo entrante — diferencias de perfil documentadas", () => {
  it("la lista de MIME del correo entrante es un subconjunto estricto del web", () => {
    for (const mime of INBOUND_MAIL_ALLOWED_MIME_TYPES) {
      expect(WEB_ATTACHMENT_POLICY.allowedMimeTypes).toContain(mime);
    }
    // La única diferencia es `application/x-zip-compressed`, que la ruta IMAP
    // nunca aceptó.
    const soloWeb = WEB_ATTACHMENT_POLICY.allowedMimeTypes.filter(
      (mime) => !INBOUND_MAIL_ALLOWED_MIME_TYPES.includes(mime),
    );
    expect(soloWeb).toEqual(["application/x-zip-compressed"]);
  });

  it("los límites de tamaño son 20 MB en web y correo entrante (unificados)", () => {
    expect(WEB_ATTACHMENT_POLICY.maxBytes).toBe(ATTACHMENT_MAX_BYTES);
    expect(INBOUND_MAIL_ATTACHMENT_POLICY.maxBytes).toBe(INBOUND_MAIL_MAX_BYTES);
    expect(IMAP_LIMITS.maxAttachmentBytes).toBe(INBOUND_MAIL_MAX_BYTES);
    expect(ATTACHMENT_MAX_BYTES).toBe(20_971_520);
    expect(INBOUND_MAIL_MAX_BYTES).toBe(20_971_520);
  });

  it("solo la ruta web exige extensión válida y en la lista blanca", () => {
    expect(WEB_ATTACHMENT_POLICY.requiresExtension).toBe(true);
    expect(WEB_ATTACHMENT_POLICY.enforceExtensionWhitelist).toBe(true);
    expect(INBOUND_MAIL_ATTACHMENT_POLICY.requiresExtension).toBe(false);
    expect(INBOUND_MAIL_ATTACHMENT_POLICY.enforceExtensionWhitelist).toBe(false);

    // Sin extensión: la web rechaza (fail-closed), el correo entrante acepta.
    const sinExtension = validateAttachmentMetadata(
      { name: "documento", type: "application/pdf", size: 100 },
      "application/pdf",
      WEB_ATTACHMENT_POLICY,
    );
    expect(sinExtension.code).toBe("extension_ausente");

    const correoSinExtension = validateAttachmentMetadata(
      { name: "documento", type: "application/pdf", size: 100 },
      "application/pdf",
      INBOUND_MAIL_ATTACHMENT_POLICY,
    );
    expect(correoSinExtension.ok).toBe(true);

    // Extensión no soportada: la web rechaza, el correo entrante la tolera.
    const webLog = validateAttachmentMetadata(
      { name: "traza.log", type: "text/plain", size: 100 },
      "text/plain",
      WEB_ATTACHMENT_POLICY,
    );
    expect(webLog.code).toBe("extension_no_permitida");

    const correoLog = validateAttachmentMetadata(
      { name: "traza.log", type: "text/plain", size: 100 },
      "text/plain",
      INBOUND_MAIL_ATTACHMENT_POLICY,
    );
    expect(correoLog.ok).toBe(true);
  });

  it("la ruta IMAP comparte la lista de MIME con el perfil de correo entrante", () => {
    expect([...IMAP_ALLOWED_ATTACHMENT_TYPES].sort()).toEqual(
      [...INBOUND_MAIL_ALLOWED_MIME_TYPES].sort(),
    );
  });
});

describe("paridad — el parser IMAP aplica la política compartida", () => {
  function correoConAdjunto(nombre: string, mime: string, contenido: string): string {
    return [
      "From: ana@example.com",
      "Subject: Archivos",
      "Content-Type: multipart/mixed; boundary=x",
      "",
      "--x",
      "Content-Type: text/plain",
      "",
      "Adjunto.",
      "--x",
      `Content-Type: ${mime}; name="${nombre}"`,
      `Content-Disposition: attachment; filename="${nombre}"`,
      "Content-Transfer-Encoding: base64",
      "",
      btoa(contenido),
      "--x--",
      "",
    ].join("\r\n");
  }

  it("acepta un PDF válido", () => {
    const parsed = parseImapEmail(new TextEncoder().encode(correoConAdjunto("evidencia.pdf", "application/pdf", "%PDF-1.7")));
    expect(parsed.attachments).toHaveLength(1);
    expect(parsed.hadBlockedAttachments).toBe(false);
  });

  it("bloquea un ejecutable (extensión bloqueada)", () => {
    // MIME permitido a propósito: lo que bloquea es la extensión ejecutable.
    const parsed = parseImapEmail(
      new TextEncoder().encode(correoConAdjunto("malware.exe", "application/pdf", "MZ")),
    );
    expect(parsed.attachments).toHaveLength(0);
    expect(parsed.hadBlockedAttachments).toBe(true);
    expect(parsed.blockedAttachmentCount).toBe(1);
    expect(parsed.blockedAttachmentReasons[0].fileName).toBe("malware.exe");
    expect(parsed.blockedAttachmentReasons[0].reason).toContain("bloqueada");
  });

  it("bloquea un ejecutable renombrado a .pdf (firma incoherente)", () => {
    const parsed = parseImapEmail(new TextEncoder().encode(correoConAdjunto("factura.pdf", "application/pdf", "MZ")));
    expect(parsed.attachments).toHaveLength(0);
    expect(parsed.hadBlockedAttachments).toBe(true);
    expect(parsed.blockedAttachmentReasons[0].reason).toContain("Falta firma");
  });

  it("bloquea un MIME fuera de la lista blanca", () => {
    const parsed = parseImapEmail(new TextEncoder().encode(correoConAdjunto("reporte.pdf", "application/x-msdownload", "%PDF-1.7")));
    expect(parsed.attachments).toHaveLength(0);
    expect(parsed.hadBlockedAttachments).toBe(true);
  });

  it("isAllowedAttachment comparte veredicto con la política compartida", () => {
    expect(isAllowedAttachment("evidencia.pdf", "application/pdf")).toBe(true);
    expect(isAllowedAttachment("malware.exe", "application/pdf")).toBe(false);
    expect(isAllowedAttachment("reporte.pdf", "application/x-msdownload")).toBe(false);
    expect(isAllowedAttachment("factura.exe.pdf", "application/pdf")).toBe(false);
  });
});

describe("ruta canónica de Storage (construida por el servidor)", () => {
  const TICKET = "6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f";

  it("usa el prefijo tickets/<uuid> y un único segmento", () => {
    const ruta = buildAttachmentStoragePath(TICKET, "token-1", "evidencia.pdf");
    expect(ruta.startsWith(`tickets/${TICKET}/`)).toBe(true);
    expect(ruta.split("/")).toHaveLength(3);
    expect(ruta.split("/")[2]).toBe("token-1-evidencia.pdf");
  });

  it("elimina los segmentos de ruta del nombre", () => {
    const ruta = buildAttachmentStoragePath(TICKET, "token-1", "../../etc/passwd.pdf");
    const segmentos = ruta.split("/");
    expect(segmentos).toHaveLength(3);
    expect(segmentos[2]).not.toContain("..");
    expect(segmentos[2]).not.toContain("/");
  });

  it("no puede producir una ruta absoluta ni con segmentos vacíos", () => {
    for (const nombre of ["/absoluto.pdf", "//doble.pdf", "..", "../", ".", "   "]) {
      const ruta = buildAttachmentStoragePath(TICKET, "token-1", nombre);
      expect(ruta.startsWith(`tickets/${TICKET}/`)).toBe(true);
      expect(ruta.split("/").every((segmento) => segmento.length > 0)).toBe(true);
      expect(ruta).not.toMatch(/(^|\/)\.\.(\/|$)/);
    }
  });

  it("dos cargas del mismo archivo producen rutas distintas", () => {
    const a = buildAttachmentStoragePath(TICKET, "token-a", "evidencia.pdf");
    const b = buildAttachmentStoragePath(TICKET, "token-b", "evidencia.pdf");
    expect(a).not.toBe(b);
  });

  it("sanea el segmento a un alfabeto seguro", () => {
    expect(sanitizeStorageSegment("evidencia (final).pdf")).toBe("evidencia_final_.pdf");
    expect(sanitizeStorageSegment("")).toBe("archivo");
    expect(sanitizeStorageSegment("....pdf")).toBe("pdf");
  });

  it("normaliza el MIME declarado", () => {
    expect(normalizeMimeType("Application/PDF; charset=utf-8")).toBe("application/pdf");
    expect(normalizeMimeType("")).toBe("");
  });
});

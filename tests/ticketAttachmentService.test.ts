/**
 * Validación instrumentada de T5 (P0.8 ETAPA 3.2) — adjuntos web.
 *
 * Valida la política aplicada por `ticketAttachmentService.addAttachment`
 * (tamaño, MIME, extensión, coherencia extensión/MIME, nombre manipulado y
 * firma del contenido) con mocks de Supabase, siguiendo el patrón de
 * `tests/portal.test.ts`.
 *
 * Escenarios cubiertos (obligatorios de la etapa):
 *  1. PDF válido menor de 20 MB → acepta.
 *  2. Exactamente 20 MB → documenta el comportamiento actual (límite inclusivo).
 *  3. Mayor de 20 MB → rechaza.
 *  4. `.exe` con MIME `application/pdf` → rechaza (bypass corregido).
 *  5. Extensión permitida + MIME no permitido → rechaza.
 *  6. Extensión no permitida + MIME aparentemente permitido → rechaza.
 *  7. Sin extensión / extensión ambigua → política explícita.
 *  8. Nombre manipulado o doble extensión → no evade la validación.
 *
 * ETAPA 3.4: la carga ya no va del navegador al bucket. El servicio invoca la
 * Edge Function `upload-ticket-attachment`, que valida en el servidor y es la
 * única vía de escritura permitida (la política de Storage cierra la
 * escritura directa). Por eso las aserciones de "subida" comprueban la
 * invocación de la función y, sobre todo, que **no** se escriba directo en
 * Storage.
 *
 * Nota de entorno: `import.meta.env` se resuelve en tiempo de transformación
 * en los módulos de `src/`, por lo que la ruta Cloudinary no se puede activar
 * desde la prueba; se cubre invocando directamente `addAttachmentCloudinary`,
 * que es el punto de entrada real de esa ruta.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(async () => ({ error: null })),
  createSignedUrl: vi.fn(async () => ({
    data: { signedUrl: "https://signed.example" },
    error: null,
  })),
  getPublicUrl: vi.fn(() => ({ data: { publicUrl: "https://public.example" } })),
  invoke: vi.fn(async () => ({
    data: {
      attachment: {
        id: "att-1",
        ticket_id: "ticket-1",
        file_path: "tickets/ticket-1/uuid-evidencia.pdf",
        file_name: "evidencia.pdf",
        file_type: "application/pdf",
        file_size: 42,
        storage_backend: "supabase",
        external_url: null,
      },
    },
    error: null,
  })),
  log: vi.fn(async () => {}),
}));

vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.insert = () => chain;
  chain.update = () => chain;
  chain.eq = () => chain;
  chain.order = () => chain;
  chain.single = async () => ({ data: { id: "att-1", file_name: "archivo" }, error: null });

  return {
    supabase: {
      auth: {},
      functions: { invoke: mocks.invoke },
      from: () => chain,
      storage: {
        from: () => ({
          upload: mocks.upload,
          createSignedUrl: mocks.createSignedUrl,
          getPublicUrl: mocks.getPublicUrl,
        }),
      },
    },
  };
});

// El historial ya no se registra desde el navegador: lo hace la Edge Function
// `upload-ticket-attachment` (dentro de la misma transacción lógica de la
// carga). El mock permite afirmar que el cliente NO lo hace.
vi.mock("@/services/ticketHistoryService", () => ({
  ticketHistoryService: { log: mocks.log },
}));

import { ticketAttachmentService } from "@/services/ticketAttachmentService";
import {
  ATTACHMENT_MAX_BYTES,
  attachmentExtension,
  attachmentExtensionSegments,
  validateAttachmentFile,
} from "@/services/attachmentPolicy";

const TICKET_ID = "ticket-1";

const PDF_BYTES = new TextEncoder().encode("%PDF-1.7\ncontenido de prueba\n%%EOF\n");
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const GIF_BYTES = new TextEncoder().encode("GIF89a0000");
const WEBP_BYTES = new TextEncoder().encode("RIFF0000WEBPVP8 ");
const ZIP_BYTES = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
const EXE_BYTES = new TextEncoder().encode("MZ\u0090\u0000\u0003\u0000\u0000\u0000\u0004\u0000\u0000\u0000");
const TXT_BYTES = new TextEncoder().encode("contenido de texto plano\n");

function makeFile(name: string, type: string, bytes: Uint8Array | string = PDF_BYTES): File {
  const content = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes;
  return new File([content], name, { type });
}

/** Archivo de tamaño exacto en bytes (el contenido no es válido: solo se valida el tamaño). */
function makeSizedFile(name: string, type: string, size: number): File {
  return new File([new Uint8Array(size)], name, { type });
}

/** Ejecuta la validación del servicio y exige rechazo con el mensaje indicado. */
async function expectRejected(file: File, mensaje: string): Promise<void> {
  await expect(ticketAttachmentService.addAttachment(TICKET_ID, file)).rejects.toThrow(mensaje);
  // La validación ocurre ANTES de cualquier escritura: ni la Edge Function se
  // invoca ni se toca Storage.
  expect(mocks.invoke).not.toHaveBeenCalled();
  expect(mocks.upload).not.toHaveBeenCalled();
  expect(mocks.log).not.toHaveBeenCalled();
}

/** Extrae los campos del FormData enviado a la Edge Function. */
function formDeInvocacion(indice = 0): FormData {
  const llamada = mocks.invoke.mock.calls[indice];
  return llamada[1]?.body as FormData;
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("T5 — política de adjuntos web: metadatos", () => {
  it("expone el límite web de 20 MB sin modificarlo", () => {
    expect(ATTACHMENT_MAX_BYTES).toBe(20 * 1024 * 1024);
    expect(ATTACHMENT_MAX_BYTES).toBe(20_971_520);
  });

  it("extrae la extensión efectiva en minúsculas", () => {
    expect(attachmentExtension("factura.PDF")).toBe("pdf");
    expect(attachmentExtension("reporte.final.pdf")).toBe("pdf");
    expect(attachmentExtension("README")).toBe("");
    expect(attachmentExtension("carpeta/archivo.txt")).toBe("txt");
    expect(attachmentExtension("carpeta\\archivo.txt")).toBe("txt");
  });

  it("enumera todos los segmentos de extensión (doble extensión)", () => {
    expect(attachmentExtensionSegments("factura.exe.pdf")).toEqual(["exe", "pdf"]);
    expect(attachmentExtensionSegments("factura.pdf.exe")).toEqual(["pdf", "exe"]);
    expect(attachmentExtensionSegments(".exe")).toEqual(["exe"]);
    expect(attachmentExtensionSegments("informe ")).toEqual([]);
  });
});

describe("T5 — Escenario 1: archivo válido menor de 20 MB", () => {
  it("acepta un PDF válido y persiste el adjunto", async () => {
    const resultado = await ticketAttachmentService.addAttachment(
      TICKET_ID,
      makeFile("evidencia.pdf", "application/pdf"),
    );

    expect(resultado).toBeTruthy();
    expect(resultado.id).toBe("att-1");
    // ETAPA 3.4: la escritura pasa por la Edge Function, no por Storage.
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.invoke.mock.calls[0][0]).toBe("upload-ticket-attachment");
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("envía el ticket y el archivo, y no una ruta calculada por el cliente", async () => {
    await ticketAttachmentService.addAttachment(
      TICKET_ID,
      makeFile("../../carpeta/reporte.pdf", "application/pdf", PDF_BYTES),
    );

    const form = formDeInvocacion();
    expect(form.get("ticket_id")).toBe(TICKET_ID);
    expect(form.get("backend")).toBe("supabase");
    expect(form.get("file")).toBeInstanceOf(File);
    // La ruta la construye el servidor: el cliente no puede elegir la clave
    // del objeto ni sobrescribir otro adjunto.
    expect(form.has("file_path")).toBe(false);
    expect(form.has("path")).toBe(false);
  });

  it("acepta imágenes, texto y office legítimos (sin regresión)", async () => {
    const casos: Array<[string, string, Uint8Array]> = [
      ["captura.png", "image/png", PNG_BYTES],
      ["captura.jpg", "image/jpeg", JPEG_BYTES],
      ["captura.gif", "image/gif", GIF_BYTES],
      ["captura.webp", "image/webp", WEBP_BYTES],
      ["notas.txt", "text/plain", TXT_BYTES],
      ["datos.csv", "text/csv", TXT_BYTES],
      ["hoja.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ZIP_BYTES],
      ["comprimido.zip", "application/zip", ZIP_BYTES],
    ];

    for (const [name, type, bytes] of casos) {
      const validacion = await validateAttachmentFile(makeFile(name, type, bytes));
      expect(validacion.ok, `esperaba aceptar ${name}`).toBe(true);
    }
  });
});

describe("T5 — Escenario 2: archivo de exactamente 20 MB", () => {
  it("acepta exactamente 20 MB (límite inclusivo, comportamiento actual)", async () => {
    const archivo = new File(
      [PDF_BYTES, new Uint8Array(ATTACHMENT_MAX_BYTES - PDF_BYTES.length)],
      "grande.pdf",
      { type: "application/pdf" },
    );
    expect(archivo.size).toBe(ATTACHMENT_MAX_BYTES);

    const validacion = await validateAttachmentFile(archivo);
    // Comportamiento vigente: la comparación es estricta (`>`), por lo que el
    // archivo de exactamente 20 MB pasa la validación de tamaño.
    expect(validacion.code).not.toBe("tamano_excedido");
    expect(validacion.ok).toBe(true);
  });
});

describe("T5 — Escenario 3: archivo mayor de 20 MB", () => {
  it("rechaza 20 MB + 1 byte antes de subir", async () => {
    await expectRejected(
      makeSizedFile("grande.pdf", "application/pdf", ATTACHMENT_MAX_BYTES + 1),
      "El archivo debe ser menor a 20MB",
    );
  });
});

describe("T5 — Escenario 4: ejecutable con MIME falsificado", () => {
  it("rechaza un .exe declarado como application/pdf", async () => {
    await expectRejected(
      makeFile("virus.exe", "application/pdf", EXE_BYTES),
      "Extensión de archivo no permitida",
    );
  });

  it("rechaza otras extensiones ejecutables con MIME permitido", async () => {
    const ejecutables = ["virus.exe", "virus.sh", "virus.bat", "virus.js", "virus.cmd", "virus.msi"];
    for (const nombre of ejecutables) {
      const archivo = makeFile(nombre, "application/pdf", EXE_BYTES);
      await expectRejected(archivo, "Extensión de archivo no permitida");
      const validacion = await validateAttachmentFile(archivo);
      expect(validacion.code).toBe("extension_bloqueada");
    }
  });
});

describe("T5 — Escenario 5: extensión permitida con MIME no permitido", () => {
  it("rechaza cuando el MIME no está en la lista blanca", async () => {
    await expectRejected(
      makeFile("reporte.pdf", "application/x-msdownload", EXE_BYTES),
      "Tipo de archivo no permitido",
    );
  });

  it("rechaza MIME vacío (tipo no determinable) aunque la extensión sea válida", async () => {
    const archivo = makeFile("reporte.pdf", "", PDF_BYTES);
    await expectRejected(archivo, "Tipo de archivo no permitido");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("mime_no_permitido");
  });
});

describe("T5 — Escenario 6: extensión no permitida con MIME aparentemente permitido", () => {
  it("rechaza una extensión fuera de la lista blanca con MIME application/pdf", async () => {
    await expectRejected(
      makeFile("datos.xyz", "application/pdf", PDF_BYTES),
      "Extensión de archivo no permitida",
    );
  });

  it("rechaza extensión no permitida con MIME de imagen", async () => {
    const archivo = makeFile("captura.pngx", "image/png", PNG_BYTES);
    await expectRejected(archivo, "Extensión de archivo no permitida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_no_permitida");
  });
});

describe("T5 — Escenario 7: sin extensión o con extensión ambigua", () => {
  it("rechaza archivos sin extensión (política explícita: fail-closed)", async () => {
    const archivo = makeFile("README", "text/plain", TXT_BYTES);
    await expectRejected(archivo, "El archivo debe incluir una extensión válida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_ausente");
  });

  it("rechaza archivos con punto final sin extensión efectiva", async () => {
    const archivo = makeFile("reporte.", "application/pdf", PDF_BYTES);
    await expectRejected(archivo, "El archivo debe incluir una extensión válida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_ausente");
  });

  it("rechaza extensiones compuestas no contempladas (tar.gz)", async () => {
    const archivo = makeFile("respaldo.tar.gz", "application/zip", ZIP_BYTES);
    await expectRejected(archivo, "Extensión de archivo no permitida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_no_permitida");
  });

  it("rechaza la extensión si el MIME no corresponde con la extensión", async () => {
    const archivo = makeFile("evidencia.pdf", "image/png", PNG_BYTES);
    await expectRejected(archivo, "El tipo de archivo no coincide con su extensión");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_mime_inconsistente");
  });
});

describe("T5 — Escenario 8: nombre manipulado o doble extensión", () => {
  it("rechaza doble extensión con ejecutable antes de la extensión real", async () => {
    const archivo = makeFile("factura.exe.pdf", "application/pdf", PDF_BYTES);
    await expectRejected(archivo, "Extensión de archivo no permitida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_bloqueada");
  });

  it("rechaza doble extensión con ejecutable al final", async () => {
    const archivo = makeFile("factura.pdf.exe", "application/pdf", EXE_BYTES);
    await expectRejected(archivo, "Extensión de archivo no permitida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_bloqueada");
  });

  it("rechaza un ejecutable renombrado a .pdf (firma de contenido incoherente)", async () => {
    const archivo = makeFile("factura.pdf", "application/pdf", EXE_BYTES);
    await expectRejected(archivo, "El contenido del archivo no corresponde con su tipo declarado");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("contenido_no_correspondiente");
  });

  it("rechaza nombres con ruta relativa manipulada y extensión ejecutable", async () => {
    const archivo = makeFile("../../etc/cron.d/virus.exe", "application/pdf", EXE_BYTES);
    await expectRejected(archivo, "Extensión de archivo no permitida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_bloqueada");
  });

  it("rechaza homoglifos de extensión (e cirílico en lugar de 'e')", async () => {
    const archivo = makeFile("factura.p\u0435f", "application/pdf", PDF_BYTES);
    await expectRejected(archivo, "Extensión de archivo no permitida");
    const validacion = await validateAttachmentFile(archivo);
    expect(validacion.code).toBe("extension_no_permitida");
  });

  it("acepta nombres legítimos con ruta, mayúsculas y espacios sobrantes", async () => {
    const validos = [
      "factura.PDF",
      "factura.pdf ",
      "carpeta/reporte.pdf",
      "carpeta\\reporte.pdf",
      "evidencia-final_2026.pdf",
    ];
    for (const nombre of validos) {
      const validacion = await validateAttachmentFile(makeFile(nombre, "application/pdf", PDF_BYTES));
      expect(validacion.ok, `esperaba aceptar ${nombre}`).toBe(true);
    }
  });

  it("no envía al servidor ninguna ruta calculada por el cliente", async () => {
    await ticketAttachmentService.addAttachment(
      TICKET_ID,
      makeFile("../../carpeta/reporte.pdf", "application/pdf", PDF_BYTES),
    );

    const form = formDeInvocacion();
    const campos = Array.from(form.keys()).sort();
    expect(campos).toEqual(["backend", "file", "ticket_id"]);
  });
});

describe("T5 — ruta Cloudinary (punto de entrada addAttachmentCloudinary)", () => {
  it("rechaza antes de invocar la Edge Function", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      ticketAttachmentService.addAttachmentCloudinary(
        TICKET_ID,
        makeFile("factura.exe.pdf", "application/pdf", PDF_BYTES),
      ),
    ).rejects.toThrow("Extensión de archivo no permitida");

    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("rechaza un ejecutable renombrado antes de invocar la Edge Function", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      ticketAttachmentService.addAttachmentCloudinary(
        TICKET_ID,
        makeFile("factura.pdf", "application/pdf", EXE_BYTES),
      ),
    ).rejects.toThrow("El contenido del archivo no corresponde con su tipo declarado");

    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sube un archivo válido a Cloudinary pasando por la Edge Function", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ public_id: "public_id", secure_url: "https://cdn.example/x.pdf", bytes: 42 }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const resultado = await ticketAttachmentService.addAttachmentCloudinary(
      TICKET_ID,
      makeFile("evidencia.pdf", "application/pdf"),
    );

    expect(resultado).toBeTruthy();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.invoke.mock.calls[0][0]).toBe("upload-ticket-attachment");
    // El backend se pide explícitamente; el navegador ya no sube a Cloudinary.
    expect(formDeInvocacion().get("backend")).toBe("cloudinary");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.upload).not.toHaveBeenCalled();
  });
});

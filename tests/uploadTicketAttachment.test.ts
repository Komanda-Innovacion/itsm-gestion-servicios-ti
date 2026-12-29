/**
 * ETAPA 3.4 — cierre del bypass de adjuntos.
 *
 * Dos niveles:
 *  1. **Comportamiento** del orquestador `_shared/attachment-upload.ts`, que
 *     es donde vive la decisión de seguridad: qué se rechaza, en qué orden y
 *     qué se escribe antes de qué. Se ejercita con dependencias falsas.
 *  2. **Contract-locks**: leen los artefactos REALES del repositorio (Edge
 *     Function, migración de Storage, `config.toml`, servicio del frontend y
 *     las otras rutas de carga) y fallan si alguien reintroduce el defecto que
 *     esta etapa corrige.
 *
 * Complementa a `tests/attachmentPolicyParity.test.ts` (paridad de la
 * política) y a `tests/ticketAttachmentService.test.ts` (flujo del cliente).
 */
import { describe, expect, it, vi } from "vite-plus/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ejecutarCargaAdjunto,
  resolverBackend,
  type AdjuntoRegistrado,
  type ContextoCarga,
  type EntradaAdjunto,
} from "../supabase/functions/_shared/attachment-upload";

const RAIZ = process.cwd();

const EDGE = readFileSync(
  join(RAIZ, "supabase/functions/upload-ticket-attachment/index.ts"),
  "utf8",
);
const ORQUESTADOR = readFileSync(
  join(RAIZ, "supabase/functions/_shared/attachment-upload.ts"),
  "utf8",
);
const MIGRACION = readFileSync(
  join(RAIZ, "supabase/migrations/20261228230000_cerrar_escritura_directa_adjuntos.sql"),
  "utf8",
);
const CONFIG = readFileSync(join(RAIZ, "supabase/config.toml"), "utf8");
const SERVICIO = readFileSync(join(RAIZ, "src/services/ticketAttachmentService.ts"), "utf8");
const PORTAL = readFileSync(join(RAIZ, "supabase/functions/create-portal-ticket/index.ts"), "utf8");
const WEBHOOK = readFileSync(
  join(RAIZ, "supabase/functions/receive-ticket-email/index.ts"),
  "utf8",
);

const TICKET = "6f1c2d3e-4b5a-4c6d-8e9f-0a1b2c3d4e5f";
const PDF = new TextEncoder().encode("%PDF-1.7\ncontenido\n%%EOF\n");
const EXE = new TextEncoder().encode("MZ\u0090\u0000\u0003\u0000\u0000\u0000\u0004\u0000\u0000\u0000");

/** Dependencias falsas con registro de llamadas. */
function contextoFalso(overrides: Partial<ContextoCarga> = {}) {
  const adjunto: AdjuntoRegistrado = {
    id: "att-1",
    ticket_id: TICKET,
    file_path: `tickets/${TICKET}/token-evidencia.pdf`,
    file_name: "evidencia.pdf",
    file_type: "application/pdf",
    file_size: PDF.length,
    storage_backend: "supabase",
    external_url: null,
  };

  const deps = {
    userId: "user-1",
    rol: "authenticated" as string | null,
    puedeVerTicket: vi.fn(async () => true),
    ticketExiste: vi.fn(async () => true),
    subir: vi.fn(async () => ({
      filePath: `tickets/${TICKET}/token-evidencia.pdf`,
      externalUrl: null,
      size: PDF.length,
    })),
    registrar: vi.fn(async () => adjunto),
    eliminar: vi.fn(async () => {}),
    registrarHistorial: vi.fn(async () => {}),
    ...overrides,
  };

  return { deps, adjunto };
}

function entradaFalso(overrides: Partial<EntradaAdjunto> = {}): EntradaAdjunto {
  return {
    ticketId: TICKET,
    backend: "supabase",
    fileName: "evidencia.pdf",
    fileType: "application/pdf",
    bytes: PDF,
    ...overrides,
  };
}

describe("ETAPA 3.4 — comportamiento del orquestador de carga", () => {
  it("acepta una carga válida y registra el adjunto", async () => {
    const { deps } = contextoFalso();
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso());

    expect(resultado.ok).toBe(true);
    if (resultado.ok) expect(resultado.attachment.id).toBe("att-1");
    expect(deps.registrar).toHaveBeenCalledTimes(1);
    expect(deps.registrarHistorial).toHaveBeenCalledTimes(1);
  });

  it("rechaza sin sesión y sin escribir nada", async () => {
    const { deps } = contextoFalso({ userId: null, rol: "anon" });
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso());

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(401);
    expect(deps.puedeVerTicket).not.toHaveBeenCalled();
    expect(deps.subir).not.toHaveBeenCalled();
    expect(deps.registrar).not.toHaveBeenCalled();
  });

  it("rechaza el rol service_role (no es atajo de autorización)", async () => {
    const { deps } = contextoFalso({ rol: "service_role" });
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso());

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(401);
    expect(deps.subir).not.toHaveBeenCalled();
  });

  it("devuelve 403 si el usuario no puede ver el ticket, sin escribir nada", async () => {
    const { deps } = contextoFalso({ puedeVerTicket: vi.fn(async () => false) });
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso());

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(403);
    expect(deps.ticketExiste).not.toHaveBeenCalled();
    expect(deps.subir).not.toHaveBeenCalled();
    expect(deps.registrar).not.toHaveBeenCalled();
  });

  it("devuelve 404 si el ticket no existe", async () => {
    const { deps } = contextoFalso({ ticketExiste: vi.fn(async () => false) });
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso());

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(404);
    expect(deps.subir).not.toHaveBeenCalled();
    expect(deps.registrar).not.toHaveBeenCalled();
  });

  it("rechaza un ticket con identificador inválido", async () => {
    const { deps } = contextoFalso();
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso({ ticketId: "../../etc" }));

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(400);
    expect(deps.subir).not.toHaveBeenCalled();
  });

  it("rechaza un backend fuera de la lista blanca", async () => {
    const { deps } = contextoFalso();
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso({ backend: "ftp" }));

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(400);
    expect(deps.subir).not.toHaveBeenCalled();
  });

  it("rechaza un ejecutable renombrado a .pdf (firma incoherente)", async () => {
    const { deps } = contextoFalso();
    const resultado = await ejecutarCargaAdjunto(
      deps,
      entradaFalso({ fileName: "factura.pdf", bytes: EXE }),
    );

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.status).toBe(400);
      expect(resultado.code).toBe("contenido_no_correspondiente");
    }
    expect(deps.subir).not.toHaveBeenCalled();
    expect(deps.registrar).not.toHaveBeenCalled();
  });

  it("rechaza una extensión ejecutable", async () => {
    const { deps } = contextoFalso();
    const resultado = await ejecutarCargaAdjunto(
      deps,
      entradaFalso({ fileName: "virus.exe", fileType: "application/pdf", bytes: EXE }),
    );

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.code).toBe("extension_bloqueada");
    expect(deps.subir).not.toHaveBeenCalled();
  });

  it("rechaza un archivo mayor de 20 MB", async () => {
    const { deps } = contextoFalso();
    const resultado = await ejecutarCargaAdjunto(
      deps,
      entradaFalso({ bytes: new Uint8Array(20 * 1024 * 1024 + 1) }),
    );

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.code).toBe("tamano_excedido");
    expect(deps.subir).not.toHaveBeenCalled();
  });

  it("elimina el archivo cuando falla el registro de metadatos", async () => {
    const { deps } = contextoFalso({ registrar: vi.fn(async () => null) });
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso());

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.status).toBe(500);
    // Compensación: sin metadatos no queda el archivo huérfano.
    expect(deps.eliminar).toHaveBeenCalledTimes(1);
    expect(deps.eliminar.mock.calls[0][0]).toContain(`tickets/${TICKET}/`);
  });

  it("no registra historial cuando la carga falla", async () => {
    const { deps } = contextoFalso({ registrar: vi.fn(async () => null) });
    await ejecutarCargaAdjunto(deps, entradaFalso());
    expect(deps.registrarHistorial).not.toHaveBeenCalled();
  });

  it("la carga correcta no propaga un fallo del historial", async () => {
    const { deps } = contextoFalso({
      registrarHistorial: vi.fn(async () => {
        throw new Error("historial caído");
      }),
    });
    const resultado = await ejecutarCargaAdjunto(deps, entradaFalso());
    expect(resultado.ok).toBe(true);
  });

  it("construye la ruta en el servidor y no acepta ninguna del cliente", async () => {
    const { deps } = contextoFalso();
    await ejecutarCargaAdjunto(deps, entradaFalso({ fileName: "../../etc/passwd.pdf" }));

    const args = deps.subir.mock.calls[0][0];
    expect(args.ruta.startsWith(`tickets/${TICKET}/`)).toBe(true);
    expect(args.ruta.split("/")).toHaveLength(3);
    expect(args.ruta).not.toContain("..");
    expect(args.ruta).not.toContain("passwd.pdf/");
  });

  it("dos cargas del mismo archivo no colisionan", async () => {
    const { deps } = contextoFalso();
    await ejecutarCargaAdjunto(deps, entradaFalso());
    await ejecutarCargaAdjunto(deps, entradaFalso());
    const rutas = deps.subir.mock.calls.map((call) => call[0].ruta);
    expect(rutas[0]).not.toBe(rutas[1]);
  });

  it("propaga al backend el tamaño real del archivo", async () => {
    const { deps } = contextoFalso();
    await ejecutarCargaAdjunto(deps, entradaFalso());
    const args = deps.subir.mock.calls[0][0];
    expect(args.bytes.length).toBe(PDF.length);
    expect(args.mime).toBe("application/pdf");
    expect(args.backend).toBe("supabase");
  });

  it("normaliza el MIME declarado", () => {
    expect(resolverBackend("SUPABASE")).toBe("supabase");
    expect(resolverBackend(" cloudinary ")).toBe("cloudinary");
    expect(resolverBackend("")).toBe("supabase");
    expect(resolverBackend("s3")).toBeNull();
  });
});

describe("ETAPA 3.4 — la Edge Function valida antes de usar service_role", () => {
  it("exige identidad autenticada con sesión validada contra Auth", () => {
    expect(EDGE).toContain("autorizarLlamada");
    expect(EDGE).toContain('autorizacion.rol !== "authenticated"');
    expect(EDGE).toContain("autorizacion.userId");
    // La anon key es pública: no puede ser atajo de autorización.
    expect(EDGE).toContain("respuestaNoAutorizado");
    // El orquestador también lo exige (no basta con el adaptador).
    expect(ORQUESTADOR).toContain('contexto.rol !== "authenticated"');
  });

  it("delega la autorización sobre el ticket en la base de datos", () => {
    expect(EDGE).toContain("portal_can_view_ticket");
    // La RPC se invoca con el cliente del usuario (su JWT), no con service_role:
    // así `auth.uid()` y `auth.jwt()` ven los claims del solicitante.
    expect(EDGE).toContain("clienteUsuario");
    expect(EDGE).toContain('Authorization: req.headers.get("Authorization")');
    expect(ORQUESTADOR).toContain("puedeVerTicket");
  });

  it("valida el archivo en el servidor con la política compartida", () => {
    expect(ORQUESTADOR).toContain("validateAttachmentBytes");
    expect(ORQUESTADOR).toContain("WEB_ATTACHMENT_POLICY");
  });

  it("no acepta la ruta del objeto desde el cliente", () => {
    expect(ORQUESTADOR).toContain("buildAttachmentStoragePath");
    expect(EDGE).not.toContain('form.get("file_path")');
    expect(EDGE).not.toContain('form.get("path")');
  });

  it("no sobrescribe objetos existentes", () => {
    expect(EDGE).toContain("upsert: false");
    expect(EDGE).not.toContain("upsert: true");
  });

  it("elimina el archivo si no puede registrar los metadatos", () => {
    expect(EDGE).toContain("admin.storage.from(BUCKET).remove([filePath])");
    expect(EDGE).toContain("destroyCloudinaryAsset");
    expect(ORQUESTADOR).toContain("contexto.eliminar(subida.filePath, backend)");
  });

  it("declara verify_jwt = true en config.toml", () => {
    expect(CONFIG).toMatch(/\[functions\.upload-ticket-attachment\][\s\S]{0,600}verify_jwt = true/);
  });
});

describe("ETAPA 3.4 — la política de Storage no permite escritura directa", () => {
  it("elimina la política de INSERT del bucket", () => {
    expect(MIGRACION).toContain(
      'DROP POLICY IF EXISTS "Portal: staff y cliente suben adjuntos a sus tickets"',
    );
    expect(MIGRACION).toContain(
      'DROP POLICY IF EXISTS "Authenticated users can upload ticket attachments"',
    );
  });

  it("la migración no crea ninguna política de escritura sobre el bucket", () => {
    // Se ignoran los comentarios: el encabezado de la migración cita la
    // política que se va a eliminar.
    const sinComentarios = MIGRACION.replace(/--[^\n]*/g, "");
    const creados = sinComentarios.match(
      /CREATE POLICY[\s\S]*?ON storage\.objects[\s\S]*?;/gi,
    );
    expect(creados ?? []).toHaveLength(0);
  });

  it("verifica en la propia migración que no queda política de escritura", () => {
    expect(MIGRACION).toContain("p.cmd IN ('INSERT', 'UPDATE', 'ALL')");
    expect(MIGRACION).toContain("El bypass seguiría abierto");
  });

  it("conserva la lectura y comprueba que el bucket sigue privado", () => {
    expect(MIGRACION).toContain("p.cmd = 'SELECT'");
    expect(MIGRACION).toContain("el bucket ticket-attachments es público");
  });

  it("restringe la ruta de metadatos a una forma canónica", () => {
    expect(MIGRACION).toContain("chk_ticket_attachments_file_path");
    expect(MIGRACION).toContain("'(^|/)\\.\\.(/|$)'");
  });

  it("deja a service_role con los privilegios que usa la Edge Function", () => {
    expect(MIGRACION).toContain("service_role perdió el INSERT sobre ticket_attachments");
  });
});

describe("ETAPA 3.4 — el frontend ya no escribe directo en Storage", () => {
  it("no sube el archivo al bucket desde el navegador", () => {
    expect(SERVICIO).not.toMatch(
      /\.storage[\s\S]{0,80}from\("ticket-attachments"\)[\s\S]{0,80}\.upload\(/,
    );
  });

  it("invoca la Edge Function con el ticket, el backend y el archivo", () => {
    expect(SERVICIO).toContain('functions.invoke("upload-ticket-attachment"');
    expect(SERVICIO).toContain('form.append("ticket_id", ticketId)');
    expect(SERVICIO).toContain('form.append("backend", backend)');
    expect(SERVICIO).toContain('form.append("file", file, file.name)');
  });

  it("mantiene la validación del cliente como defensa en profundidad", () => {
    expect(SERVICIO).toContain("validateAttachmentFile");
  });

  it("propaga el mensaje real del servidor al usuario", () => {
    expect(SERVICIO).toContain("mensajeDelServidor");
    expect(SERVICIO).toContain("context.json()");
  });
});

describe("ETAPA 3.4 — las otras rutas de carga usan la política compartida", () => {
  it("el portal valida los adjuntos en el servidor", () => {
    expect(PORTAL).toContain("validateAttachmentFile");
    expect(PORTAL).toContain("WEB_ATTACHMENT_POLICY");
    expect(PORTAL).toContain("buildAttachmentStoragePath");
    // La allowlist propia queda sustituida por la política compartida.
    expect(PORTAL).not.toContain("const ALLOWED_MIME =");
  });

  it("el webhook de correo valida los adjuntos en el servidor", () => {
    expect(WEBHOOK).toContain("validateAttachmentBytes");
    expect(WEBHOOK).toContain("INBOUND_MAIL_ATTACHMENT_POLICY");
    expect(WEBHOOK).toContain("buildAttachmentStoragePath");
  });
});

import { describe, expect, it } from "vite-plus/test";
import {
  buildAttachmentKey,
  buildAttachmentStoragePath,
  buildImapInboundIdentity,
  diagnoseAttachmentStorage,
} from "../supabase/functions/_shared/inbound-attachment-receipts";

describe("recuperación de adjuntos entrantes", () => {
  it("genera la misma clave y ruta al reintentar el mismo upload", async () => {
    const bytes = new TextEncoder().encode("%PDF-1.7 prueba");
    const first = await buildAttachmentKey("<m@example.com>", 0, "evidencia.pdf", "application/pdf", bytes);
    const second = await buildAttachmentKey("<m@example.com>", 0, "evidencia.pdf", "application/pdf", bytes);

    expect(second).toBe(first);
    expect(buildAttachmentStoragePath("ticket-1", first, "evidencia.pdf"))
      .toBe(buildAttachmentStoragePath("ticket-1", second, "evidencia.pdf"));

    const different = await buildAttachmentKey("<m@example.com>", 0, "evidencia.pdf", "application/pdf", new TextEncoder().encode("%PDF-1.7 distinto"));
    expect(different).not.toBe(first);
  });

  it("distingue un mensaje IMAP sin Message-ID sin usar el asunto", () => {
    expect(buildImapInboundIdentity(null, "INBOX", 77, 123))
      .toBe("imap:inbox:77:123");
  });

  it("reporta pendientes, receipts sin objeto y objetos huérfanos sin borrar nada", () => {
    const diagnostics = diagnoseAttachmentStorage(
      [
        { message_id: "m-1", storage_path: "tickets/t-1/a", status: "uploaded" },
        { message_id: "m-2", storage_path: "tickets/t-2/missing", status: "metadata_saved" },
      ],
      [{ path: "tickets/t-1/a" }, { path: "tickets/t-3/orphan" }],
    );

    expect(diagnostics).toEqual([
      { path: "tickets/t-1/a", issue: "receipt_pendiente" },
      { path: "tickets/t-2/missing", issue: "receipt_sin_objeto" },
      { path: "tickets/t-3/orphan", issue: "objeto_sin_receipt" },
    ]);
  });
});

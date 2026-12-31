import { describe, expect, it } from "vite-plus/test";
import { resolveCidImages } from "../src/utils/ticketEmailHtml.ts";
import type { TicketAttachment } from "../src/types/helpdesk.ts";

const attachments: TicketAttachment[] = [
  {
    id: "att-1",
    ticket_id: "t1",
    file_path: "uuid/image001.png",
    file_name: "image001.png",
    file_type: "image/png",
    file_size: 123,
    storage_backend: "supabase",
  },
  {
    id: "att-2",
    ticket_id: "t1",
    file_path: "uuid/firma.jpg",
    file_name: "firma.jpg",
    file_type: "image/jpeg",
    file_size: 456,
    storage_backend: "cloudinary",
    external_url: "https://res.cloudinary.com/demo/image/upload/firma.jpg",
  },
];

describe("resolveCidImages", () => {
  it("resuelve cid por nombre de archivo y quita imágenes cid irresolubles", () => {
    const html =
      '<p>Hola <img src="cid:image001.png@01DAABC" alt="image001.png"> y <img src="cid:inexistente.png" alt="rota"></p>';
    const result = resolveCidImages(html, attachments, {
      "att-1": "https://storage.example/signed/image001.png",
    });

    expect(result.resolvedCount).toBe(1);
    expect(result.unresolvedCids).toEqual(["inexistente.png"]);
    expect(result.html).toContain('src="https://storage.example/signed/image001.png"');
    expect(result.html).not.toContain("cid:inexistente.png");
  });

  it("usa external_url de Cloudinary para cid y respeta entidades", () => {
    const result = resolveCidImages(
      '<img src="cid:firma.jpg@abc">',
      attachments,
      {},
    );
    expect(result.resolvedCount).toBe(1);
    expect(result.html).toContain("https://res.cloudinary.com/demo/image/upload/firma.jpg");
    expect(result.unresolvedCids).toEqual([]);
  });

  it("conserva imágenes que no son cid", () => {
    const result = resolveCidImages('<img src="https://cdn.example/ok.png">', attachments, {});
    expect(result.resolvedCount).toBe(0);
    expect(result.html).toContain("https://cdn.example/ok.png");
  });
});

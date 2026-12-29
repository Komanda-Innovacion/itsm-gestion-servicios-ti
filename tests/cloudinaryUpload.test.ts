import { describe, expect, it, vi } from "vite-plus/test";
import { uploadToCloudinary, type CloudinaryConfig } from "../supabase/functions/_shared/cloudinary-upload";

const config: CloudinaryConfig = {
  cloudName: "prueba",
  apiKey: "clave",
  apiSecret: "secreto",
};

describe("subidas Cloudinary con public_id determinista", () => {
  it("envía public_id y overwrite=false para impedir sobrescritura", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({
        public_id: "tickets/t-1/inbound-hash-a.pdf",
        secure_url: "https://res.cloudinary.test/a.pdf",
        bytes: 4,
      }), { status: 200 }),
    );

    const result = await uploadToCloudinary(
      config,
      "itsm-images/tickets/t-1",
      "a.pdf",
      new Uint8Array([1, 2, 3, 4]),
      "application/pdf",
      "tickets/t-1/inbound-hash-a.pdf",
    );

    const body = fetchMock.mock.calls[0][1]?.body;
    expect(result?.publicId).toBe("tickets/t-1/inbound-hash-a.pdf");
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("public_id")).toBe("tickets/t-1/inbound-hash-a.pdf");
    expect((body as FormData).get("overwrite")).toBe("false");
    fetchMock.mockRestore();
  });

  it("devuelve null ante fallo de red y permite que el llamador marque error", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("timeout"));
    await expect(uploadToCloudinary(
      config,
      "itsm-images/tickets/t-1",
      "a.pdf",
      new Uint8Array([1]),
      "application/pdf",
      "tickets/t-1/inbound-hash-a.pdf",
    )).resolves.toBeNull();
    fetchMock.mockRestore();
  });
});

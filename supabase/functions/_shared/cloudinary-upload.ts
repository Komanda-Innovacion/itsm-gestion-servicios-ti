// Helper compartido: subida a Cloudinary (Upload API REST) desde Edge Functions.
// Usa Basic Auth (api_key:api_secret) — sin cálculo de firmas.
// Si Cloudinary no está configurado (CLOUDINARY_ENABLED !== 'true') o falla,
// el llamador debe usar el fallback a Supabase Storage — retorna null.
//
// Env vars requeridas (supabase secrets set):
//   CLOUDINARY_ENABLED=true, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY,
//   CLOUDINARY_API_SECRET

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  if (Deno.env.get("CLOUDINARY_ENABLED") !== "true") return null;
  const cloudName = Deno.env.get("CLOUDINARY_CLOUD_NAME") || "";
  const apiKey = Deno.env.get("CLOUDINARY_API_KEY") || "";
  const apiSecret = Deno.env.get("CLOUDINARY_API_SECRET") || "";
  if (!cloudName || !apiKey || !apiSecret) {
    console.warn("Cloudinary enabled but missing config vars");
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

export interface CloudinaryUploadResult {
  publicId: string;
  publicUrl: string;
  size: number;
}

// Sube bytes a Cloudinary. folder ej. `tickets/<ticketId>` o `invoices`.
// resourceType 'auto' detecta el tipo (image/raw/…). Retorna null si no está
// configurado o falla (el llamador aplica fallback a Supabase Storage).
export async function uploadToCloudinary(
  cfg: CloudinaryConfig,
  folder: string,
  fileName: string,
  bytes: Uint8Array,
  contentType: string,
  /** `public_id` determinista opcional (reintentos idempotentes sin sobrescribir). */
  publicId?: string,
): Promise<CloudinaryUploadResult | null> {
  try {
    const form = new FormData();
    form.append(
      "file",
      new Blob([bytes], { type: contentType || "application/octet-stream" }),
      fileName,
    );
    form.append("folder", folder);
    if (publicId) {
      form.append("public_id", publicId);
      form.append("overwrite", "false");
    } else {
      form.append("use_filename", "true");
      form.append("unique_filename", "true");
    }
    form.append("resource_type", "auto");
    // Explícitos: sin esto algunos assets pueden quedar no-entregables
    form.append("type", "upload");
    form.append("access_mode", "public");

    const credentials = btoa(`${cfg.apiKey}:${cfg.apiSecret}`);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/auto/upload`, {
      method: "POST",
      headers: { Authorization: `Basic ${credentials}` },
      body: form,
    });
    if (!res.ok) {
      console.error(`Cloudinary upload failed: ${res.status} ${await res.text()}`);
      return null;
    }
    const data = await res.json();
    return {
      publicId: data.public_id,
      publicUrl: data.secure_url,
      size: data.bytes ?? bytes.length,
    };
  } catch (err) {
    console.error("Cloudinary upload error:", err);
    return null;
  }
}

// URL optimizada para render inline en tickets (imágenes): ancho máx 1200,
// formato y calidad automáticos. Solo aplica a delivery URLs de tipo image;
// para otros tipos retorna la URL original.
export function optimizedImageUrl(secureUrl: string): string {
  if (!secureUrl || !secureUrl.includes("/image/upload/")) return secureUrl;
  return secureUrl.replace("/image/upload/", "/image/upload/w_1200,q_auto,f_auto/");
}

// Firma un destroy (borrado) server-side. Retorna true si Cloudinary confirma.
export async function destroyCloudinaryAsset(
  cfg: CloudinaryConfig,
  publicId: string,
  resourceType = "auto",
): Promise<boolean> {
  try {
    const credentials = btoa(`${cfg.apiKey}:${cfg.apiSecret}`);
    const form = new FormData();
    form.append("public_id", publicId);
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/destroy`,
      {
        method: "POST",
        headers: { Authorization: `Basic ${credentials}` },
        body: form,
      },
    );
    if (!res.ok) {
      console.error(`Cloudinary destroy failed: ${res.status} ${await res.text()}`);
      return false;
    }
    const data = await res.json();
    return data.result === "ok" || data.result === "not found";
  } catch (err) {
    console.error("Cloudinary destroy error:", err);
    return false;
  }
}

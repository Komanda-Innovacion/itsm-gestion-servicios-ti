// Extracción de imágenes inline (data: URIs y cid:) de tickets.description_html
// a Cloudinary. Causa del TOAST de ~283MB: cada firma/logo/screenshot inline
// pesa 2-5MB en base64. Los <img src> reescritos usan URLs optimizadas
// (w_1200,q_auto,f_auto); la fila de adjunto guarda la secure_url original.
// Uso: receive-ticket-email (correos nuevos) y migrate-ticket-html-to-cloudinary (backfill).
import { getCloudinaryConfig, uploadToCloudinary, optimizedImageUrl } from "./cloudinary-upload.ts";

export const MAX_INLINE_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_HTML_BYTES = 500 * 1024;

function base64ToBytes(b64: string): Uint8Array | null {
  try {
    const binary = atob(b64.replace(/\s+/g, ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

export interface SlimResult {
  html: string;
  inlineCount: number;
  changed: boolean;
}

// Extrae imágenes inline a Cloudinary, reescribe <img src>, inserta filas en
// ticket_attachments (backend='cloudinary'). Si Cloudinary no está configurado,
// retorna el HTML intacto (sin pérdida de datos) — configurar los secrets
// CLOUDINARY_* activa el slimming.
export async function slimTicketHtml(
  supabase: any,
  ticketId: string,
  html: string,
  cidToUrl: Map<string, string> = new Map(),
): Promise<SlimResult> {
  if (!html) return { html, inlineCount: 0, changed: false };
  const cldCfg = getCloudinaryConfig();
  if (!cldCfg) {
    console.warn(
      "Cloudinary not configured: keeping original HTML (set CLOUDINARY_* secrets to enable slimming)",
    );
    return { html, inlineCount: 0, changed: false };
  }
  let slimHtml = html;

  // 1) data: URIs -> Cloudinary (placeholder si la imagen es inválida)
  const dataImgRe = /<img\b[^>]*?\bsrc\s*=\s*(['"])data:([^;'"\s]+);base64,([^'"]*)\1/gi;
  let inlineCount = 0;
  const uploads: Promise<void>[] = [];
  slimHtml = slimHtml.replace(
    dataImgRe,
    (_match: string, quote: string, mime: string, b64: string) => {
      inlineCount++;
      const bytes = base64ToBytes(b64);
      if (!bytes || bytes.length === 0 || bytes.length > MAX_INLINE_IMAGE_BYTES) {
        return `<img src=${quote}${quote} alt="[imagen inline removida por tamaño]" data-removed="true">`;
      }
      const n = inlineCount;
      const fileName = `inline-${n}`;
      uploads.push(
        (async () => {
          const up = await uploadToCloudinary(
            cldCfg,
            `itsm-images/tickets/${ticketId}`,
            fileName,
            bytes,
            mime || "image/png",
          );
          if (up) {
            await supabase.from("ticket_attachments").insert({
              ticket_id: ticketId,
              file_path: up.publicId,
              file_name: fileName,
              file_type: mime || "image/png",
              file_size: bytes.length,
              storage_backend: "cloudinary",
              external_url: up.publicUrl,
            });
          }
        })().catch((e) => console.error("Inline Cloudinary upload error:", e)),
      );
      return `<img src=${quote}__CLD_INLINE_${n}__${quote} alt="imagen adjunta">`;
    },
  );
  await Promise.all(uploads);
  if (inlineCount > 0) {
    const { data: inlineRows } = await supabase
      .from("ticket_attachments")
      .select("file_name, external_url")
      .eq("ticket_id", ticketId)
      .eq("storage_backend", "cloudinary")
      .like("file_name", "inline-%");
    const urlByName = new Map(
      (inlineRows || []).map((r: any) => [r.file_name, optimizedImageUrl(r.external_url)]),
    );
    slimHtml = slimHtml.replace(/__CLD_INLINE_(\d+)__/g, (_m: string, n: string) => {
      return urlByName.get(`inline-${n}`) || "";
    });
  }

  // 2) cid: -> URL del adjunto correspondiente
  slimHtml = slimHtml.replace(
    /<img\b[^>]*?\bsrc\s*=\s*(['"])cid:([^'"]+)\1/gi,
    (match: string, _quote: string, cid: string) => {
      const url = cidToUrl.get(cid.toLowerCase().replace(/[<>]/g, ""));
      if (url) return match.replace(`cid:${cid}`, url);
      return match.replace(/<img\b/i, '<img data-cid-unresolved="true"');
    },
  );

  // 3) Red de seguridad: ningún data: URI largo llega a la BD
  slimHtml = slimHtml.replace(/src=(["'])data:[^"']*\1/gi, 'src=$1$1 data-removed="true"');

  // 4) Tope de tamaño del HTML final
  if (slimHtml.length > MAX_HTML_BYTES) {
    console.warn(`HTML still ${slimHtml.length} chars after slimming, truncating`);
    slimHtml = slimHtml.slice(0, MAX_HTML_BYTES) + "<!-- truncated for size -->";
  }

  return { html: slimHtml, inlineCount, changed: slimHtml !== html };
}

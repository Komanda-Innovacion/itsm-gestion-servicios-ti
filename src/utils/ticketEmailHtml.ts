import type { TicketAttachment } from "@/types/helpdesk";

export interface CidResolutionResult {
  html: string;
  resolvedCount: number;
  unresolvedCids: string[];
}

const IMG_TAG_RE = /<img\b[^>]*>/gi;
const SRC_ATTR_RE = /\bsrc\s*=\s*(["'])(.*?)\1/i;
const ALT_ATTR_RE = /\balt\s*=\s*(["'])(.*?)\1/i;

function normalizarCid(cid: string): string {
  let value = cid.trim().replace(/^cid:/i, "").replace(/^<|>$/g, "");
  try {
    value = decodeURIComponent(value);
  } catch {
    // Se conserva el valor original si no es un URI codificado válido.
  }
  return value.trim();
}

function candidatosCid(cid: string): Set<string> {
  const lower = normalizarCid(cid).toLowerCase();
  const sinQuery = lower.split(/[?#]/)[0] || lower;
  const sinAngulos = sinQuery.replace(/^<|>$/g, "");
  const antesDeArroba = sinAngulos.split("@")[0] || sinAngulos;
  const basename = antesDeArroba.split("/").pop() || antesDeArroba;
  return new Set([lower, sinAngulos, antesDeArroba, basename].filter(Boolean));
}

export function esAdjuntoImagen(attachment: TicketAttachment): boolean {
  const type = String(attachment.file_type || "").toLowerCase();
  if (type.startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(attachment.file_name || "");
}

export function resolverUrlAdjunto(
  attachment: TicketAttachment,
  attachmentUrls: Record<string, string> = {},
): string {
  const url = String(attachment.external_url || attachmentUrls[attachment.id] || "").trim();
  if (!url || /^cid:/i.test(url)) return "";
  if (/^https?:\/\//i.test(url) || url.startsWith("blob:") || url.startsWith("data:image/")) {
    return url;
  }
  return "";
}

export function buscarAdjuntoParaCid(
  cid: string,
  attachments: TicketAttachment[],
  alt?: string | null,
): TicketAttachment | undefined {
  const candidatos = candidatosCid(cid);
  const coincidencia = attachments.find((attachment) => {
    const nombre = String(attachment.file_name || "").trim().toLowerCase();
    return nombre && candidatos.has(nombre);
  });
  if (coincidencia) return coincidencia;

  const altNormalizado = String(alt || "").trim().toLowerCase();
  if (altNormalizado) {
    return attachments.find(
      (attachment) =>
        String(attachment.file_name || "").trim().toLowerCase() === altNormalizado ||
        altNormalizado.endsWith(`/${String(attachment.file_name || "").trim().toLowerCase()}`),
    );
  }
  return undefined;
}

function escaparAtributo(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Reemplaza `<img src="cid:...">` por la URL del adjunto correspondiente
 * (buscando por nombre de archivo) y elimina las imágenes cid irresolubles
 * para no renderizar iconos de imagen rota.
 */
export function resolveCidImages(
  html: string,
  attachments: TicketAttachment[] = [],
  attachmentUrls: Record<string, string> = {},
): CidResolutionResult {
  if (!html) return { html: "", resolvedCount: 0, unresolvedCids: [] };

  let resolvedCount = 0;
  const unresolvedCids: string[] = [];

  const resultado = html.replace(IMG_TAG_RE, (tag) => {
    const srcMatch = tag.match(SRC_ATTR_RE);
    if (!srcMatch) return tag;
    const quote = srcMatch[1];
    const src = srcMatch[2].trim();

    if (!/^cid:/i.test(src)) {
      // Evita imágenes con src vacío o inválido.
      if (!src || src === "#") return "";
      return tag;
    }

    const cid = normalizarCid(src.replace(/^cid:/i, ""));
    const alt = tag.match(ALT_ATTR_RE)?.[2] || null;
    const attachment = buscarAdjuntoParaCid(cid, attachments, alt);
    const url = attachment ? resolverUrlAdjunto(attachment, attachmentUrls) : "";

    if (!url) {
      unresolvedCids.push(cid);
      return "";
    }

    resolvedCount += 1;
    const nuevoTag = tag.replace(SRC_ATTR_RE, `src=${quote}${escaparAtributo(url)}${quote}`);
    return nuevoTag;
  });

  return { html: resultado, resolvedCount, unresolvedCids };
}

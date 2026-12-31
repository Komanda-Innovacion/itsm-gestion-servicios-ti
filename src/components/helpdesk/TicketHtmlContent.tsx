import { useEffect, useMemo, useRef, type MouseEvent, type SyntheticEvent } from "react";
import DOMPurify from "dompurify";
import type { TicketAttachment } from "@/types/helpdesk";
import {
  esAdjuntoImagen,
  resolverUrlAdjunto,
  resolveCidImages,
} from "@/utils/ticketEmailHtml";
import { repairBrokenSpanishEncoding } from "@/utils/repairSpanishEncoding";

const ALLOWED_TAGS = [
  "p",
  "br",
  "b",
  "i",
  "u",
  "strong",
  "em",
  "a",
  "img",
  "div",
  "span",
  "table",
  "tr",
  "td",
  "th",
  "tbody",
  "thead",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "hr",
];

export function sanitizeTicketEmailHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ["href", "src", "alt", "width", "height", "class", "target", "rel"],
    ALLOW_DATA_ATTR: false,
    ADD_DATA_URI_TAGS: ["img"],
  } as any) as unknown as string;
}

interface TicketHtmlContentProps {
  html: string;
  attachments?: TicketAttachment[];
  attachmentUrls?: Record<string, string>;
  className?: string;
  sanitize?: boolean;
}

/**
 * Renderiza HTML de correo/ticket resolviendo imágenes inline `cid:` por
 * nombre de archivo contra los adjuntos del ticket. Si una imagen no tiene
 * URL válida, se omite y se muestran los adjuntos de imagen como miniaturas
 * clicables. Los errores de carga ocultan el icono roto (`onError`).
 */
export function TicketHtmlContent({
  html,
  attachments = [],
  attachmentUrls = {},
  className,
  sanitize = true,
}: TicketHtmlContentProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  const resolved = useMemo(() => {
    const repairedHtml = repairBrokenSpanishEncoding(html);
    const safeHtml = sanitize ? sanitizeTicketEmailHtml(repairedHtml) : repairedHtml;
    return resolveCidImages(safeHtml, attachments, attachmentUrls);
  }, [html, sanitize, attachments, attachmentUrls]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const handleError = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "IMG") {
        target.style.display = "none";
        target.setAttribute("data-image-error", "true");
      }
    };
    root.addEventListener("error", handleError, true);
    return () => root.removeEventListener("error", handleError, true);
  }, [resolved.html]);

  const miniaturas = useMemo(
    () =>
      attachments
        .filter(esAdjuntoImagen)
        .map((attachment) => ({
          attachment,
          url: resolverUrlAdjunto(attachment, attachmentUrls),
        }))
        .filter((item) => Boolean(item.url)),
    [attachments, attachmentUrls],
  );

  const handleContentClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target?.closest?.("a")) return;
    const img = target?.closest?.("img");
    const src = img?.getAttribute("src");
    if (src) window.open(src, "_blank", "noopener,noreferrer");
  };

  const handleImageError = (event: SyntheticEvent<HTMLImageElement>) => {
    event.currentTarget.style.display = "none";
    event.currentTarget.setAttribute("data-image-error", "true");
  };

  return (
    <div className="min-w-0 space-y-3">
      <div
        ref={containerRef}
        className={className}
        onClick={handleContentClick}
        onErrorCapture={(event) => {
          const target = event.target as HTMLElement | null;
          if (target?.tagName === "IMG") {
            target.style.display = "none";
            target.setAttribute("data-image-error", "true");
          }
        }}
        dangerouslySetInnerHTML={{ __html: resolved.html }}
      />

      {resolved.unresolvedCids.length > 0 && miniaturas.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Imágenes adjuntas
          </p>
          <div className="flex flex-wrap gap-2">
            {miniaturas.map(({ attachment, url }) => (
              <a
                key={attachment.id}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                title={attachment.file_name}
                className="group block h-20 w-20 overflow-hidden rounded-lg border border-white/[0.08] bg-white/[0.03] transition-colors hover:border-white/20"
              >
                <img
                  src={url}
                  alt={attachment.file_name}
                  loading="lazy"
                  onError={handleImageError}
                  className="h-full w-full object-cover transition-transform group-hover:scale-105"
                />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

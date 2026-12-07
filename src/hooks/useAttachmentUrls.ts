import { useEffect, useState } from "react";
import type { TicketAttachment } from "@/types/helpdesk";
import { ticketAttachmentService } from "@/services/ticketAttachmentService";

/**
 * Resuelve URLs firmadas de adjuntos (bucket privado) para usarlas en <a href>.
 * Devuelve un mapa attachmentId → URL; vacío mientras resuelve.
 */
export function useAttachmentUrls(attachments?: TicketAttachment[] | null) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const list = attachments ?? [];
    if (list.length === 0) {
      setUrls({});
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    (async () => {
      const entries = await Promise.all(
        list.map(async (a) => {
          try {
            return [a.id, await ticketAttachmentService.resolveAttachmentUrl(a)] as const;
          } catch {
            return [a.id, ""] as const;
          }
        }),
      );

      if (!cancelled) {
        setUrls(Object.fromEntries(entries));
        setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [attachments]);

  return { urls, isLoading };
}

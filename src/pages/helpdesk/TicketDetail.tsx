import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { ticketService } from "@/services/ticketService";
import { TicketStatusSelect } from "@/components/helpdesk/TicketStatusSelect";
import { TicketSidebar } from "@/components/helpdesk/TicketSidebar";
import { TicketComments } from "@/components/helpdesk/TicketComments";
import { TicketActions } from "@/components/helpdesk/TicketActions";
import { TicketHtmlContent } from "@/components/helpdesk/TicketHtmlContent";
import { useAttachmentUrls } from "@/hooks/useAttachmentUrls";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import DOMPurify from "dompurify";
import { ConvertToKnowledgeDialog } from "@/components/ai-assistant/ConvertToKnowledgeDialog";
import { useAuth } from "@/contexts/AuthContext";
import { TicketSentimentTimeline } from "@/components/intelligence-dashboard/TicketSentimentTimeline";
import "@/components/intelligence-dashboard/intelligence.css";
import { formatSentenceCase, formatShortRelativeTime } from "@/utils/formatters";
import { repairBrokenSpanishEncoding } from "@/utils/repairSpanishEncoding";

const TICKET_SURFACE =
  "ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6";

export default function TicketDetail() {
  // Limpia artefactos de HTML malformado de correos (Outlook/VML): nodos de texto
  // que son restos de atributos, ej. alt="firma..."> — se ven como basura bajo la imagen
  const cleanStrayNodes = (html: string): string => {
    try {
      const tpl = document.createElement("div");
      tpl.innerHTML = html;
      const walker = document.createTreeWalker(tpl, NodeFilter.SHOW_TEXT);
      const toRemove: Node[] = [];
      const strayRe = /^\s*(alt|src|title|href|width|height)="[^"]*"\s*>?\s*$/i;
      let node: Node | null;
      while ((node = walker.nextNode())) {
        if (strayRe.test(node.textContent || "")) toRemove.push(node);
      }
      toRemove.forEach((n) => n.parentNode?.removeChild(n));
      // Restos de Office (<o:p>&nbsp;</o:p>) que dejan huecos vacíos
      tpl.querySelectorAll("o\\:p").forEach((el) => {
        if (!el.textContent?.replace(/[\s ]/g, "") && !el.querySelector("img")) {
          el.parentNode?.removeChild(el);
        }
      });
      return tpl.innerHTML;
    } catch {
      return html;
    }
  };
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { isAdmin, isTechnician, canViewIntelligence } = useAuth();
  const [showConvertDialog, setShowConvertDialog] = useState(false);
  const canEdit = isAdmin || isTechnician;

  const queryClient = useQueryClient();
  const {
    data: ticket,
    isLoading,
    refetch,
    error: ticketError,
  } = useQuery({
    queryKey: ["ticket", id],
    queryFn: () => ticketService.fetchTicketById(id!),
    enabled: !!id,
  });

  const { data: ticketAttachments = [] } = useQuery({
    queryKey: ["ticket-attachments", id],
    queryFn: () => ticketService.fetchTicketAttachments(id!),
    enabled: !!id,
  });
  const { urls: ticketAttachmentUrls } = useAttachmentUrls(ticketAttachments);

  useDetalleUbicacion(
    ticket
      ? {
          etiqueta: ticket.ticket_number,
          copiar: ticket.ticket_number,
        }
      : null,
  );

  // Manejo de errores (React Query v5 no admite onError en useQuery)
  useEffect(() => {
    if (!ticketError) return;
    const message = ticketError instanceof Error ? ticketError.message : String(ticketError);
    toast.error(`Error al cargar ticket: ${message}`);
  }, [ticketError]);

  const handleTicketUpdated = useCallback(() => {
    refetch();
    if (id) {
      queryClient.invalidateQueries({ queryKey: ["ticket-history", id] });
      queryClient.invalidateQueries({ queryKey: ["ticket-comments", id] });
    }
  }, [refetch, queryClient, id]);

  // HTML sanitizado + sin artefactos (aplica a tickets viejos y nuevos)
  const cleanedHtml = useMemo(() => {
    if (!ticket?.description_html) return "";
    const sanitized = DOMPurify.sanitize(ticket.description_html, {
      ALLOWED_TAGS: [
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
      ],
      ALLOWED_ATTR: ["href", "src", "alt", "width", "height", "class", "target", "rel"],
      ALLOW_DATA_ATTR: false,
      // Needed for signatures that come as inline base64 images (data:image/...)
      ADD_DATA_URI_TAGS: ["img"],
    } as any) as unknown as string;
    return cleanStrayNodes(sanitized);
  }, [ticket?.description_html]);

  if (isLoading) {
    return (
      <section className={TICKET_SURFACE} aria-label="Detalle de ticket">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10 bg-white/[0.06]" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-48 bg-white/[0.06]" />
            <Skeleton className="h-4 w-96 bg-white/[0.04]" />
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Skeleton className="h-[400px] bg-white/[0.04]" />
          </div>
          <Skeleton className="h-[400px] bg-white/[0.04]" />
        </div>
      </section>
    );
  }

  if (ticketError) {
    const message = ticketError instanceof Error ? ticketError.message : String(ticketError);
    return (
      <section className={TICKET_SURFACE} aria-label="Detalle de ticket">
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="mb-4 h-12 w-12 text-destructive" />
          <h2 className="type-section-title">No se pudo cargar el ticket</h2>
          <p className="mt-1 max-w-md text-slate-400">{message}</p>
          <div className="mt-4 flex gap-2">
            <Button
              onClick={() => refetch()}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              Reintentar
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate("/helpdesk/tickets")}
              className="border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:text-slate-50"
            >
              Volver a Tickets
            </Button>
          </div>
        </div>
      </section>
    );
  }

  if (!ticket) {
    return (
      <section className={TICKET_SURFACE} aria-label="Detalle de ticket">
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <AlertCircle className="mb-4 h-12 w-12 text-slate-500" />
          <h2 className="type-section-title">Ticket no encontrado</h2>
          <p className="mt-1 text-slate-400">
            El ticket que buscas no existe o fue eliminado.
          </p>
          <Button
            onClick={() => navigate("/helpdesk/tickets")}
            className="mt-4 bg-indigo-600 text-white hover:bg-indigo-500"
          >
            Volver a Tickets
          </Button>
        </div>
      </section>
    );
  }

  const contactName =
    ticket.contacts?.full_name ||
    ticket.helpdesk_clients?.full_name ||
    ticket.sender_name ||
    ticket.sender_email ||
    "Sin contacto";
  const contactEmail =
    ticket.contacts?.email || ticket.helpdesk_clients?.email || ticket.sender_email || null;
  const branchName =
    ticket.branches?.name || ticket.helpdesk_clients?.business_units?.name || null;

  const contextItems: Array<{ key: string; content: ReactNode }> = [
    { key: "contact", content: <span>{contactName}</span> },
  ];
  if (contactEmail) {
    contextItems.push({ key: "email", content: <span>{contactEmail}</span> });
  }
  if (branchName) {
    contextItems.push({ key: "branch", content: <span>{branchName}</span> });
  }
  contextItems.push({
    key: "time",
    content: (
      <span
        title={
          ticket.created_at
            ? format(new Date(ticket.created_at), "PPP 'a las' p", { locale: es })
            : undefined
        }
      >
        {formatShortRelativeTime(ticket.created_at)}
      </span>
    ),
  });

  return (
    <section className={TICKET_SURFACE} aria-label="Detalle de ticket">
      {/* Header limpio: volver, folio, título, contexto y estado */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            aria-label="Volver"
            className="mt-0.5 shrink-0 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>

          <div className="min-w-0 flex-1">
            <span className="font-mono text-xs text-slate-400">{ticket.ticket_number}</span>
            <h1 className="mt-0.5 break-words text-xl font-semibold tracking-tight text-slate-50 sm:text-2xl">
              {formatSentenceCase(ticket.title)}
            </h1>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
              {contextItems.map((item, index) => (
                <span key={item.key} className="inline-flex min-w-0 items-center gap-2">
                  {index > 0 && (
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                  )}
                  {item.content}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:pt-1">
          <TicketStatusSelect ticket={ticket} onTicketUpdated={handleTicketUpdated} />
        </div>
      </header>

      {/* Description - Render HTML if available (for emails with signatures/images), otherwise plain text */}
      {(ticket.description || ticket.description_html) && (
        <div className="min-w-0 max-w-full overflow-x-auto break-words rounded-xl border border-white/[0.08] bg-white/[0.02] p-4 [overflow-wrap:anywhere]">
          {ticket.description_html ? (
            // Render sanitized HTML for email content (preserves images, signatures, formatting)
            // Imágenes acotadas (firmas en alta resolución) + clic para ver tamaño completo
            <TicketHtmlContent
              html={cleanedHtml}
              attachments={ticketAttachments}
              attachmentUrls={ticketAttachmentUrls}
              sanitize={false}
              className="prose prose-sm prose-invert max-w-full min-w-0 break-words [overflow-wrap:anywhere]
                  prose-img:max-w-full prose-img:h-auto prose-img:rounded
                  prose-p:my-2 prose-a:text-indigo-300 prose-a:break-all
                  [&_img]:max-h-[320px] [&_img]:w-auto [&_img]:max-w-full [&_img]:cursor-zoom-in [&_img]:object-contain [&_img]:bg-white [&_img]:rounded
                  [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto
                  [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:whitespace-pre-wrap [&_pre]:break-words"
            />
          ) : (
            // Plain text fallback
            <p className="type-body whitespace-pre-wrap leading-relaxed text-slate-200">
              {repairBrokenSpanishEncoding(
                ticket.description.replace(/<!--\s*email_id:[^>]+-->/g, "").trim(),
              )}
            </p>
          )}
        </div>
      )}

      <TicketSentimentTimeline ticketId={ticket.id} canView={canViewIntelligence} />

      {/* Main Content Grid */}
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-3">
        {/* Left Column - Comments (Main Focus) */}
        <div className="min-w-0 lg:col-span-2">
          <TicketComments
            ticketId={ticket.id}
            currentStatus={ticket.status}
            ticket={{
              ticket_number: ticket.ticket_number,
              title: ticket.title,
              helpdesk_clients: ticket.helpdesk_clients,
              sender_email: ticket.sender_email,
              sender_name: ticket.sender_name,
              created_by: ticket.created_by || undefined,
            }}
          />
        </div>

        {/* Right Column - Sidebar */}
        <div className="min-w-0 space-y-4 lg:order-last">
          {ticket.status === "cerrado" && canEdit && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowConvertDialog(true)}
              className="w-full gap-1.5 border-white/[0.08] bg-white/[0.03] text-slate-200 hover:bg-white/[0.06] hover:text-slate-50"
            >
              <Sparkles className="h-4 w-4" />
              Convertir en Conocimiento
            </Button>
          )}
          <TicketSidebar ticket={ticket} onTicketUpdated={handleTicketUpdated} />
          <TicketActions ticket={ticket} onTicketUpdated={handleTicketUpdated} />
        </div>
      </div>

      {showConvertDialog && (
        <ConvertToKnowledgeDialog
          open={showConvertDialog}
          onOpenChange={setShowConvertDialog}
          ticket={ticket}
          onSuccess={refetch}
        />
      )}
    </section>
  );
}

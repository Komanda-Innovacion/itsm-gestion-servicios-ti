import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Clock,
  User,
  Building,
  Mail,
  Calendar,
  AlertCircle,
  FileText,
  Sparkles,
  Shield,
  AlertTriangle,
  Info,
  Clock as ClockIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { ticketService } from "@/services/ticketService";
import { TicketStatusSelect } from "@/components/helpdesk/TicketStatusSelect";
import { TicketSidebar } from "@/components/helpdesk/TicketSidebar";
import { TicketComments } from "@/components/helpdesk/TicketComments";
import { TicketActions } from "@/components/helpdesk/TicketActions";
import { Skeleton } from "@/components/ui/skeleton";
import { format, formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import DOMPurify from "dompurify";
import { ConvertToKnowledgeDialog } from "@/components/ai-assistant/ConvertToKnowledgeDialog";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { CalculatedPriority, getCalculatedPriorityConfig, formatSLADueAt } from "@/types/helpdesk";
import { TicketSentimentTimeline } from "@/components/intelligence-dashboard/TicketSentimentTimeline";

const priorityConfig: Record<string, { label: string; className: string }> = {
  baja: {
    label: "Baja",
    className: "bg-slate-500/10 text-slate-600 border-slate-200 dark:border-slate-700",
  },
  media: {
    label: "Media",
    className: "bg-blue-500/10 text-blue-600 border-blue-200 dark:border-blue-700",
  },
  alta: {
    label: "Alta",
    className: "bg-orange-500/10 text-orange-600 border-orange-200 dark:border-orange-700",
  },
  critica: {
    label: "Crítica",
    className: "bg-red-500/10 text-red-600 border-red-200 dark:border-red-700",
  },
};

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
        if (!el.textContent?.replace(/[\s ]/g, "") && !el.querySelector("img")) {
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
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-10 w-10" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-96" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Skeleton className="h-[400px]" />
          </div>
          <Skeleton className="h-[400px]" />
        </div>
      </div>
    );
  }

  if (ticketError) {
    const message = ticketError instanceof Error ? ticketError.message : String(ticketError);
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertCircle className="h-12 w-12 text-destructive mb-4" />
        <h2 className="type-section-title">No se pudo cargar el ticket</h2>
        <p className="text-muted-foreground mt-1 max-w-md">{message}</p>
        <div className="flex gap-2 mt-4">
          <Button onClick={() => refetch()}>Reintentar</Button>
          <Button variant="outline" onClick={() => navigate("/helpdesk/tickets")}>
            Volver a Tickets
          </Button>
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertCircle className="h-12 w-12 text-muted-foreground mb-4" />
        <h2 className="type-section-title">Ticket no encontrado</h2>
        <p className="text-muted-foreground mt-1">
          El ticket que buscas no existe o fue eliminado.
        </p>
        <Button onClick={() => navigate("/helpdesk/tickets")} className="mt-4">
          Volver a Tickets
        </Button>
      </div>
    );
  }

  const priority = priorityConfig[ticket.priority] || priorityConfig.media;

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            className="shrink-0 mt-1"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-sm font-mono text-muted-foreground">
                {ticket.ticket_number}
              </span>
              <Badge variant="outline" className={priority.className}>
                {priority.label}
              </Badge>
              {ticket.ticket_categories && (
                <Badge
                  variant="secondary"
                  style={{
                    backgroundColor: `${ticket.ticket_categories.color}20`,
                    color: ticket.ticket_categories.color,
                    borderColor: ticket.ticket_categories.color,
                  }}
                  className="border"
                >
                  {ticket.ticket_categories.name}
                </Badge>
              )}
            </div>

            <h1 className="type-page-title break-words">
              {ticket.title}
            </h1>

            {/* Client & Meta Info */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-muted-foreground">
              {ticket.contacts ? (
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" />
                  <span>{ticket.contacts.full_name}</span>
                  {ticket.contacts.role && (
                    <Badge variant="outline" className="ml-1 text-[10px] py-0 px-1.5">
                      {ticket.contacts.role.replace("_", " ")}
                    </Badge>
                  )}
                </div>
              ) : ticket.helpdesk_clients ? (
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5" />
                  <span>{ticket.helpdesk_clients.full_name}</span>
                </div>
              ) : (
                (ticket.sender_name || ticket.sender_email) && (
                  <div className="flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5" />
                    <span>{ticket.sender_name || ticket.sender_email}</span>
                    <Badge
                      variant="outline"
                      className="ml-1 text-[10px] py-0 px-1.5 border-amber-400 text-amber-700 dark:text-amber-300"
                    >
                      No registrado
                    </Badge>
                  </div>
                )
              )}
              {(ticket.contacts?.email || ticket.helpdesk_clients?.email || ticket.sender_email) && (
                <div className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {ticket.contacts?.email || ticket.helpdesk_clients?.email || ticket.sender_email}
                  </span>
                </div>
              )}
              {ticket.branches ? (
                <div className="flex items-center gap-1.5">
                  <Building className="h-3.5 w-3.5" />
                  <span>{ticket.branches.name}</span>
                  {ticket.accounts && (
                    <Badge variant="outline" className="ml-1 text-[10px] py-0 px-1.5">
                      {ticket.accounts.commercial_name}
                    </Badge>
                  )}
                </div>
              ) : ticket.helpdesk_clients?.business_units ? (
                <div className="flex items-center gap-1.5">
                  <Building className="h-3.5 w-3.5" />
                  <span>{ticket.helpdesk_clients.business_units.name}</span>
                </div>
              ) : null}
              
              {/* B2B: Policy Badge & Calculated Priority */}
              {(ticket.policy_tier_snapshot || ticket.calculated_priority) && (
                <div className="flex items-center gap-1.5 flex-wrap" style={{ borderLeft: "2px solid currentColor", paddingLeft: "0.5rem" }}>
                  {/* Policy Badge */}
                  {ticket.policy_plans && (
                    <Badge
                      variant="outline"
                      className="gap-1 border"
                      style={{
                        backgroundColor: `${ticket.policy_plans.color_hex}15`,
                        color: ticket.policy_plans.color_hex,
                        borderColor: ticket.policy_plans.color_hex,
                      }}
                    >
                      {ticket.policy_plans.name}
                      {ticket.policy_tier_snapshot === "vip_24_7" && <Sparkles className="h-3 w-3" />}
                    </Badge>
                  )}
                  
                  {/* Calculated Priority */}
                  {ticket.calculated_priority && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "gap-1 border",
                        getCalculatedPriorityConfig(ticket.calculated_priority as CalculatedPriority).bgColor,
                        getCalculatedPriorityConfig(ticket.calculated_priority as CalculatedPriority).color,
                        getCalculatedPriorityConfig(ticket.calculated_priority as CalculatedPriority).borderColor
                      )}
                    >
                      {ticket.calculated_priority.replace("_", " ")}
                      {ticket.requires_admin_clearance && (
                        <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-100 text-red-700">
                          <Shield className="h-2.5 w-2.5" />
                          ADMIN
                        </span>
                      )}
                    </Badge>
                  )}
                  
                  {/* SLA Due */}
                  {ticket.sla_due_at && (
                    <Badge
                      variant="outline"
                      className={cn(
                        "gap-1",
                        formatSLADueAt(ticket.sla_due_at).isOverdue ? "bg-red-50 text-red-700 border-red-200" :
                        formatSLADueAt(ticket.sla_due_at).isWarning ? "bg-amber-50 text-amber-700 border-amber-200" :
                        "bg-muted text-muted-foreground border-transparent"
                      )}
                    >
                      <ClockIcon className="h-3 w-3" />
                      SLA: {formatSLADueAt(ticket.sla_due_at).text}
                      {formatSLADueAt(ticket.sla_due_at).isOverdue && <AlertCircle className="h-3 w-3" />}
                      {formatSLADueAt(ticket.sla_due_at).isWarning && !formatSLADueAt(ticket.sla_due_at).isOverdue && <AlertTriangle className="h-3 w-3" />}
                    </Badge>
                  )}
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                <span title={format(new Date(ticket.created_at!), "PPP 'a las' p", { locale: es })}>
                  {formatDistanceToNow(new Date(ticket.created_at!), {
                    addSuffix: true,
                    locale: es,
                  })}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Status Selector & Convert Button */}
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {ticket.status === "cerrado" && canEdit && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowConvertDialog(true)}
              className="gap-1.5"
            >
              <Sparkles className="h-4 w-4" />
              Convertir en Conocimiento
            </Button>
          )}
          <TicketStatusSelect ticket={ticket} onTicketUpdated={handleTicketUpdated} />
        </div>
      </div>

      {/* Description - Render HTML if available (for emails with signatures/images), otherwise plain text */}
      {(ticket.description || ticket.description_html) && (
        <div className="rounded-lg border bg-muted/30 p-4 min-w-0 max-w-full overflow-x-auto break-words [overflow-wrap:anywhere]">
          {ticket.description_html ? (
            // Render sanitized HTML for email content (preserves images, signatures, formatting)
            // Imágenes acotadas (firmas en alta resolución) + clic para ver tamaño completo
            <div
              className="prose prose-sm max-w-full min-w-0 break-words [overflow-wrap:anywhere] dark:prose-invert
                  prose-img:max-w-full prose-img:h-auto prose-img:rounded
                  prose-p:my-2 prose-a:text-primary prose-a:break-all
                  [&_img]:max-h-[320px] [&_img]:w-auto [&_img]:max-w-full [&_img]:cursor-zoom-in [&_img]:object-contain [&_img]:bg-white [&_img]:rounded
                  [&_table]:block [&_table]:max-w-full [&_table]:overflow-x-auto
                  [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_pre]:whitespace-pre-wrap [&_pre]:break-words"
              title="Clic en una imagen para verla en tamaño completo"
              onClick={(e) => {
                const el = e.target as HTMLElement;
                if (el?.closest?.("a")) return; // respeta links originales del correo
                const img = el?.closest?.("img");
                const src = img?.getAttribute("src");
                if (src) window.open(src, "_blank", "noopener,noreferrer");
              }}
              dangerouslySetInnerHTML={{
                __html: cleanedHtml,
              }}
            />
          ) : (
            // Plain text fallback
            <p className="type-body whitespace-pre-wrap leading-relaxed text-foreground/90">
              {ticket.description.replace(/<!--\s*email_id:[^>]+-->/g, "").trim()}
            </p>
          )}
        </div>
      )}

      <TicketSentimentTimeline ticketId={ticket.id} canView={canViewIntelligence} />

      {/* Main Content Grid */}
      <div className="grid gap-6 min-w-0 lg:grid-cols-3">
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
        <div className="space-y-4 min-w-0 lg:order-last">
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
    </div>
  );
}

import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Ticket as TicketIcon, Calendar } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, PriorityBadge } from "@/components/portal/PortalBadges";
import { TicketComments } from "@/components/helpdesk/TicketComments";
import { TicketAttachments } from "@/components/helpdesk/TicketAttachments";
import { portalService } from "@/services/portalService";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { format } from "date-fns";
import { es } from "date-fns/locale";

export default function PortalTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: identity } = usePortalIdentity();

  const {
    data: ticket,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["portal-ticket", id],
    queryFn: () => portalService.fetchTicket(id!),
    enabled: Boolean(id && identity),
    staleTime: 15 * 1000,
  });

  const miTicket =
    ticket && (ticket.client_id === identity?.clientId || ticket.sender_email === identity?.email);

  useDetalleUbicacion(
    ticket
      ? {
          etiqueta: ticket.ticket_number,
          copiar: ticket.ticket_number,
        }
      : null,
  );

  if (!identity) {
    return (
      <Card className="max-w-2xl mx-auto">
        <CardContent className="p-6 text-sm text-muted-foreground text-center">
          Para consultar solicitudes debes estar registrado como cliente de soporte. Contacta a TI.
        </CardContent>
      </Card>
    );
  }

  const displayError =
    error instanceof Error && error.message.includes("No tienes acceso")
      ? "No tienes acceso a esta solicitud"
      : error
        ? "No se pudo cargar la solicitud"
        : null;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <Button
        variant="ghost"
        size="sm"
        className="-ml-2"
        onClick={() => navigate("/portal/mis-solicitudes")}
      >
        <ArrowLeft className="h-4 w-4 mr-1" /> Mis solicitudes
      </Button>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : displayError || !ticket || !miTicket ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground text-center">
            {displayError || "No tienes acceso a esta solicitud"}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-col sm:flex-row sm:items-start gap-2 sm:justify-between">
                <div className="min-w-0">
                  <div className="text-muted-foreground flex items-center gap-1 type-data">
                    <TicketIcon className="h-3.5 w-3.5" />
                    {ticket.ticket_number}
                  </div>
                  <CardTitle className="text-lg md:text-xl">{ticket.title}</CardTitle>
                </div>
                <div className="flex gap-2 shrink-0">
                  <PriorityBadge priority={ticket.priority} />
                  <StatusBadge status={ticket.status} />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                {ticket.ticket_categories && (
                  <Badge variant="outline">{ticket.ticket_categories.name}</Badge>
                )}
                <span className="flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Creada{" "}
                  {ticket.created_at
                    ? format(new Date(ticket.created_at), "dd MMM yyyy, HH:mm", { locale: es })
                    : ""}
                </span>
                <span>
                  Última actualización{" "}
                  {ticket.updated_at
                    ? format(new Date(ticket.updated_at), "dd MMM yyyy, HH:mm", { locale: es })
                    : ""}
                </span>
                {ticket.status === "pendiente" && (
                  <span className="text-amber-600 font-medium">
                    Equipo de TI solicitando información
                  </span>
                )}
              </div>

              {/* Descripción */}
              <div className="rounded-md border bg-muted/20 p-3 prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown>{ticket.description || ""}</ReactMarkdown>
              </div>

              {ticket.ticket_categories?.requires_asset && ticket.assets && (
                <div className="rounded-md border p-3 flex items-center gap-2 text-sm">
                  <span className="font-medium">Equipo reportado:</span>
                  <span>
                    {ticket.assets.description} · {ticket.assets.brand} {ticket.assets.model}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Conversación + adjuntos (componentes del Help Desk existentes) */}
          <TicketComments
            ticketId={ticket.id}
            currentStatus={ticket.status}
            ticket={{
              ticket_number: ticket.ticket_number,
              title: ticket.title,
              helpdesk_clients: null,
              sender_email: ticket.sender_email || null,
              sender_name: ticket.sender_name || null,
              created_by: ticket.created_by,
            }}
          />
          <TicketAttachments ticketId={ticket.id} />
        </>
      )}
    </div>
  );
}

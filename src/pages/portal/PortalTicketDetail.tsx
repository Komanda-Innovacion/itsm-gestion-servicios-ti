import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  ArrowLeft,
  Building2,
  Calendar,
  MessageSquare,
  ShieldCheck,
  Ticket as TicketIcon,
  User,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, PriorityBadge } from "@/components/portal/PortalBadges";
import { PortalTicketConversation } from "@/components/portal/PortalTicketConversation";
import { portalService } from "@/services/portalService";
import { useDetalleUbicacion } from "@/contexts/LocationContext";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import "@/components/intelligence-dashboard/intelligence.css";

export default function PortalTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile, role, isAdmin, isTechnician } = useAuth();
  const { data: identity, isLoading: identityLoading } = usePortalIdentity();

  const isInternalStaff =
    isAdmin ||
    isTechnician ||
    role === "auditor" ||
    role === "owner" ||
    ["admin", "owner", "tecnico", "auditor"].includes(profile?.role ?? "");
  const canUsePortal = Boolean(identity) || isInternalStaff;

  const {
    data: ticket,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["portal-ticket", id],
    queryFn: () => portalService.fetchTicket(id!),
    enabled: Boolean(id) && canUsePortal,
    staleTime: 15 * 1000,
    retry: false,
  });

  useDetalleUbicacion(
    ticket
      ? {
          etiqueta: ticket.ticket_number,
          copiar: ticket.ticket_number,
        }
      : null,
  );

  const displayError =
    error instanceof Error && error.message.includes("No tienes acceso")
      ? "No tienes acceso a esta solicitud"
      : error
        ? "No se pudo cargar la solicitud"
        : null;

  const requesterName =
    ticket?.contacts?.full_name ||
    ticket?.sender_name ||
    ticket?.sender_email ||
    ticket?.profiles?.full_name ||
    "Sin solicitante";

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Detalle de solicitud"
    >
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className={cn(
              "-ml-2 h-8 gap-1.5 px-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.05] hover:text-slate-100",
            )}
            onClick={() => navigate("/portal")}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al portal
          </Button>
          {!identity && isInternalStaff && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/[0.08] px-2.5 py-1 text-[11px] font-medium text-indigo-200">
              <ShieldCheck className="h-3 w-3" />
              Vista previa interna
            </span>
          )}
        </div>

        {identityLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-2xl bg-white/[0.04]" />
            <Skeleton className="h-48 w-full rounded-2xl bg-white/[0.04]" />
          </div>
        ) : !canUsePortal ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-8 text-center text-xs text-slate-400">
            Para consultar solicitudes debes estar registrado como contacto de soporte. Contacta a
            TI.
          </div>
        ) : isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-32 w-full rounded-2xl bg-white/[0.04]" />
            <Skeleton className="h-56 w-full rounded-2xl bg-white/[0.04]" />
          </div>
        ) : displayError || !ticket ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-8 text-center text-xs text-slate-400">
            {displayError || "No tienes acceso a esta solicitud"}
          </div>
        ) : (
          <>
            <article className="space-y-4 rounded-2xl border border-white/[0.06] bg-[#131722] p-4 text-slate-100 shadow-none sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-slate-500">
                    <TicketIcon className="h-3.5 w-3.5" />
                    {ticket.ticket_number}
                  </div>
                  <h1 className="text-lg font-semibold tracking-tight text-slate-50 sm:text-xl">
                    {ticket.title}
                  </h1>
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  <PriorityBadge priority={ticket.priority} />
                  <StatusBadge status={ticket.status} />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/[0.06] pt-3 text-[11px] text-slate-400">
                {ticket.ticket_categories && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-slate-200">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: ticket.ticket_categories.color || "#64748b" }}
                    />
                    {ticket.ticket_categories.name}
                  </span>
                )}
                {ticket.branches?.name && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="h-3 w-3" />
                    {ticket.branches.name}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <User className="h-3 w-3" />
                  {requesterName}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Calendar className="h-3 w-3" />
                  Creada{" "}
                  {ticket.created_at
                    ? format(new Date(ticket.created_at), "dd MMM yyyy, HH:mm", { locale: es })
                    : "—"}
                </span>
                <span className="tabular-nums">
                  Actualizada{" "}
                  {ticket.updated_at
                    ? format(new Date(ticket.updated_at), "dd MMM yyyy, HH:mm", { locale: es })
                    : "—"}
                </span>
                {ticket.status === "pendiente" && (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                    <MessageSquare className="h-3 w-3" />
                    Equipo de TI solicitando información
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
                <div className="prose prose-sm prose-invert max-w-none prose-p:my-1.5 prose-p:leading-relaxed prose-pre:bg-[#0B0E14]">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {ticket.description || ""}
                  </ReactMarkdown>
                </div>
              </div>

              {ticket.ticket_categories?.requires_asset && ticket.assets && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-xs">
                  <span className="font-medium text-slate-200">Equipo reportado:</span>
                  <span className="text-slate-400">
                    {ticket.assets.description} · {ticket.assets.brand} {ticket.assets.model}
                  </span>
                </div>
              )}
            </article>

            <PortalTicketConversation ticketId={ticket.id} ticketStatus={ticket.status} />
          </>
        )}
      </div>
    </section>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertOctagon,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock3,
  FileSearch,
  RotateCw,
  ShieldCheck,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CustomerExperienceRiskTicket } from "@/types/customerExperience";
import { InfoTooltip } from "./InfoTooltip";
import type { EvidenceDialogData } from "./InteractionEvidenceDialog";

interface Props {
  tickets: CustomerExperienceRiskTicket[];
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  onOpenEvidence: (data: EvidenceDialogData) => void;
}

type Severidad = CustomerExperienceRiskTicket["risk_level"];

const SEVERIDAD: Record<
  Severidad,
  { etiqueta: string; icono: LucideIcon; iconoClase: string; badgeClase: string }
> = {
  critical: {
    etiqueta: "Crítico",
    icono: AlertOctagon,
    iconoClase: "text-red-400",
    badgeClase: "bg-red-500/12 text-red-200",
  },
  high: {
    etiqueta: "Alto",
    icono: AlertTriangle,
    iconoClase: "text-amber-300",
    badgeClase: "bg-amber-400/12 text-amber-200",
  },
  medium: {
    etiqueta: "Medio",
    icono: Clock3,
    iconoClase: "text-slate-300",
    badgeClase: "bg-white/[0.07] text-slate-300",
  },
  low: {
    etiqueta: "Bajo",
    icono: Circle,
    iconoClase: "text-slate-400",
    badgeClase: "bg-white/[0.05] text-slate-400",
  },
};

const MAX_VISIBLES = 5;

function EstadoCarga() {
  return (
    <div className="space-y-4 py-1" aria-hidden="true">
      {[1, 2, 3, 4].map((indice) => (
        <div key={indice} className="flex items-center gap-3">
          <div className="h-4 w-4 shrink-0 animate-pulse rounded-full bg-white/[0.06]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-white/[0.06]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
          </div>
          <div className="h-5 w-16 animate-pulse rounded-full bg-white/[0.05]" />
        </div>
      ))}
    </div>
  );
}

export function CustomerRiskList({ tickets, isLoading, error, onRetry, onOpenEvidence }: Props) {
  const [mostrarTodos, setMostrarTodos] = useState(false);
  const visibles = mostrarTodos ? tickets : tickets.slice(0, MAX_VISIBLES);
  const ocultos = Math.max(0, tickets.length - MAX_VISIBLES);

  return (
    <article className="ki-card flex h-full min-w-0 flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Requieren seguimiento</h3>
          <InfoTooltip label="Explicar tickets que requieren seguimiento">
            <p className="font-medium text-slate-100">Tickets en riesgo</p>
            <p>
              Casos ordenados por severidad según frustración, sentimiento negativo, deterioro,
              brecha comunicativa o falta de respuesta.
            </p>
            <p>
              <span className="text-slate-100">Ver</span> abre la evidencia y la recomendación de
              IA para revisión humana.
            </p>
          </InfoTooltip>
        </div>
        {!isLoading && tickets.length > 0 && (
          <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
            {tickets.length} {tickets.length === 1 ? "caso" : "casos"}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="mt-5 flex-1">
          <EstadoCarga />
        </div>
      ) : error && tickets.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <p className="text-sm text-slate-300">No se pudieron cargar los casos</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="ki-focus-ring inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-indigo-300 hover:bg-white/[0.05]"
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              Reintentar
            </button>
          )}
        </div>
      ) : tickets.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          <p className="text-sm text-slate-300">Sin señales de riesgo</p>
          <p className="text-xs text-slate-400">No hay tickets en riesgo para estos filtros.</p>
        </div>
      ) : (
        <>
          <ul className="-mx-1 mt-3 flex-1 divide-y divide-white/[0.05]">
            {visibles.map((ticket) => {
              const severidad = SEVERIDAD[ticket.risk_level] ?? SEVERIDAD.medium;
              const Icono = severidad.icono;
              const cliente = ticket.client_name || ticket.contact_name || "Cliente sin identificar";
              const evidencia = ticket.last_evidence ?? [];
              const puedeVerEvidencia = evidencia.length > 0 || Boolean(ticket.last_recommendation);
              const meta = `${ticket.ticket_number} · ${cliente}${
                ticket.branch_name ? ` · ${ticket.branch_name}` : ""
              }`;

              const abrirEvidencia = () =>
                onOpenEvidence({
                  title: `${ticket.ticket_number} · ${ticket.ticket_title}`,
                  subtitle: cliente,
                  speakerRole: "customer",
                  occurredAt: ticket.last_customer_at,
                  sentiment: ticket.last_sentiment,
                  frustration: ticket.last_frustration,
                  experienceRisk: ticket.last_experience_risk,
                  confidence: ticket.last_confidence,
                  evidence: evidencia,
                  recommendation: ticket.last_recommendation,
                  description: (ticket.risk_reasons ?? []).join(" · "),
                });

              return (
                <li key={ticket.ticket_id} className="flex items-center gap-3 px-1 py-3">
                  <Icono
                    className={cn("h-4 w-4 shrink-0", severidad.iconoClase)}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-[13px] font-medium leading-5 text-slate-100"
                      title={ticket.ticket_title}
                    >
                      {ticket.ticket_title}
                    </p>
                    <p
                      className="truncate text-[11px] leading-4 text-slate-400 tabular-nums"
                      title={meta}
                    >
                      <Link
                        to={`/helpdesk/tickets/${ticket.ticket_id}`}
                        className="ki-focus-ring rounded text-slate-300 underline-offset-2 hover:text-slate-100 hover:underline"
                      >
                        {ticket.ticket_number}
                      </Link>
                      <span aria-hidden="true"> · </span>
                      {cliente}
                      {ticket.branch_name && (
                        <>
                          <span aria-hidden="true"> · </span>
                          {ticket.branch_name}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium",
                        severidad.badgeClase,
                      )}
                      title={(ticket.risk_reasons ?? []).join(" · ") || undefined}
                    >
                      {severidad.etiqueta}
                    </span>
                    {puedeVerEvidencia ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={abrirEvidencia}
                        className="ki-focus-ring h-7 gap-1 rounded-lg px-2 text-[11px] font-medium text-slate-300 hover:bg-white/[0.06] hover:text-slate-50"
                      >
                        <FileSearch className="h-3 w-3" aria-hidden="true" />
                        Ver
                      </Button>
                    ) : (
                      <Button
                        asChild
                        size="sm"
                        variant="ghost"
                        className="ki-focus-ring h-7 gap-1 rounded-lg px-2 text-[11px] font-medium text-slate-300 hover:bg-white/[0.06] hover:text-slate-50"
                      >
                        <Link to={`/helpdesk/tickets/${ticket.ticket_id}`}>
                          Ver
                          <span className="sr-only"> ticket {ticket.ticket_number}</span>
                        </Link>
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {ocultos > 0 && (
            <button
              type="button"
              onClick={() => setMostrarTodos((valor) => !valor)}
              className="ki-focus-ring mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-medium text-slate-400 transition-colors hover:bg-white/[0.04] hover:text-slate-200"
            >
              {mostrarTodos ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  Mostrar menos
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  Ver {ocultos} más
                </>
              )}
            </button>
          )}
        </>
      )}
    </article>
  );
}

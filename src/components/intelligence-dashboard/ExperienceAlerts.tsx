import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  BellOff,
  Check,
  CheckCheck,
  FileSearch,
  Play,
  RotateCw,
  X,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUpdateCustomerExperienceAlert } from "@/hooks/useCustomerExperienceAlerts";
import { cn } from "@/lib/utils";
import {
  ALERT_STATUS_LABEL,
  NIVEL_LABEL,
  type CustomerExperienceAlert,
} from "@/types/customerExperience";
import { IconActionButton } from "./IconActionButton";
import { InfoTooltip } from "./InfoTooltip";
import { formatearFechaCorta } from "./intelligenceFormat";
import type { EvidenceDialogData } from "./InteractionEvidenceDialog";

interface Props {
  alerts: CustomerExperienceAlert[];
  isLoading: boolean;
  error?: unknown;
  onRetry?: () => void;
  canManage: boolean;
  onOpenEvidence: (data: EvidenceDialogData) => void;
}

type Pestana = "abiertas" | "todas";
type Accion = "reconocer" | "seguimiento" | "resolver" | "descartar";

const ABIERTAS = new Set<CustomerExperienceAlert["status"]>(["new", "acknowledged", "in_progress"]);

const PUNTO_SEVERIDAD: Record<CustomerExperienceAlert["severity"], string> = {
  critical: "bg-red-400",
  high: "bg-amber-300",
  medium: "bg-slate-400",
  low: "bg-slate-600",
};

function EstadoCarga() {
  return (
    <div className="space-y-4 py-2" aria-hidden="true">
      {[1, 2, 3, 4].map((indice) => (
        <div key={indice} className="flex items-start gap-2.5">
          <div className="mt-1 h-2 w-2 shrink-0 animate-pulse rounded-full bg-white/[0.08]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-white/[0.06]" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-white/[0.04]" />
          </div>
          <div className="h-6 w-14 animate-pulse rounded-lg bg-white/[0.05]" />
        </div>
      ))}
    </div>
  );
}

export function ExperienceAlerts({
  alerts,
  isLoading,
  error,
  onRetry,
  canManage,
  onOpenEvidence,
}: Props) {
  const [pestana, setPestana] = useState<Pestana>("abiertas");
  const [pendiente, setPendiente] = useState<{ id: string; accion: Accion } | null>(null);
  const mutation = useUpdateCustomerExperienceAlert();

  const abiertas = alerts.filter((alerta) => ABIERTAS.has(alerta.status));
  const visibles = pestana === "abiertas" ? abiertas : alerts;

  const cambiarEstado = async (
    alertaId: string,
    status: CustomerExperienceAlert["status"],
    accion: Accion,
  ) => {
    setPendiente({ id: alertaId, accion });
    try {
      await mutation.mutateAsync({ alertId: alertaId, status });
      toast.success(`Alerta marcada como ${ALERT_STATUS_LABEL[status].toLowerCase()}`);
    } catch {
      toast.error("No se pudo actualizar la alerta");
    } finally {
      setPendiente(null);
    }
  };

  return (
    <Tabs
      value={pestana}
      onValueChange={(valor) => setPestana(valor as Pestana)}
      className="ki-card flex min-w-0 lg:h-full flex-col p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Centro de alertas</h3>
          <InfoTooltip label="Explicar centro de alertas">
            <p className="font-medium text-slate-100">Alertas de experiencia</p>
            <p>
              Señales de frustración, sentimiento negativo, deterioro, brecha comunicativa o cierre
              sin confirmación. Requieren revisión humana.
            </p>
            <p>Las acciones solo actualizan el estado de la alerta; no modifican el ticket.</p>
          </InfoTooltip>
        </div>
        <TabsList className="h-8 shrink-0 rounded-lg bg-white/[0.04] p-0.5">
          <TabsTrigger
            value="abiertas"
            className="h-7 gap-1.5 rounded-md px-2.5 text-[11px] font-medium text-slate-400 data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-100 data-[state=active]:shadow-none"
          >
            Abiertas
            <span className="tabular-nums text-slate-400">{abiertas.length}</span>
          </TabsTrigger>
          <TabsTrigger
            value="todas"
            className="h-7 gap-1.5 rounded-md px-2.5 text-[11px] font-medium text-slate-400 data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-100 data-[state=active]:shadow-none"
          >
            Todas
            <span className="tabular-nums text-slate-400">{alerts.length}</span>
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value={pestana} className="mt-3 flex-1 focus-visible:outline-none">
        {isLoading ? (
          <EstadoCarga />
        ) : error && alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <p className="text-sm text-slate-300">No se pudieron cargar las alertas</p>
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
        ) : visibles.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <BellOff className="h-5 w-5 text-slate-500" aria-hidden="true" />
            <p className="text-sm text-slate-300">
              {pestana === "abiertas" ? "Sin alertas abiertas" : "Sin alertas registradas"}
            </p>
            {pestana === "abiertas" && alerts.length > 0 ? (
              <button
                type="button"
                onClick={() => setPestana("todas")}
                className="ki-focus-ring rounded-md px-2 py-1 text-xs text-indigo-300 hover:bg-white/[0.05]"
              >
                Ver todas ({alerts.length})
              </button>
            ) : (
              <p className="text-xs text-slate-400">
                Aparecerán cuando el análisis detecte señales que requieran revisión.
              </p>
            )}
          </div>
        ) : (
          <ul className="-mx-1 divide-y divide-white/[0.05]">
            {visibles.map((alerta) => {
              const ticket = alerta.tickets;
              const evidencia = alerta.evidence ?? [];
              const cliente =
                ticket?.helpdesk_clients?.full_name || ticket?.contacts?.full_name || null;
              const ocupada = pendiente?.id === alerta.id;
              const estadoVisible = !ABIERTAS.has(alerta.status)
                ? ALERT_STATUS_LABEL[alerta.status]
                : null;
              const severidad = NIVEL_LABEL[alerta.severity];

              return (
                <li
                  key={alerta.id}
                  className={cn(
                    "flex items-start gap-2.5 px-1 py-3",
                    !ABIERTAS.has(alerta.status) && "opacity-70",
                  )}
                >
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      PUNTO_SEVERIDAD[alerta.severity],
                    )}
                    title={`Severidad ${severidad}`}
                    aria-hidden="true"
                  />
                  <span className="sr-only">Severidad {severidad}.</span>

                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-[13px] font-medium leading-5 text-slate-100"
                      title={alerta.title}
                    >
                      {alerta.title}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] leading-4 text-slate-400 tabular-nums">
                      {ticket?.ticket_number ? (
                        <Link
                          to={`/helpdesk/tickets/${alerta.ticket_id}`}
                          className="ki-focus-ring rounded text-slate-300 underline-offset-2 hover:text-slate-100 hover:underline"
                        >
                          {ticket.ticket_number}
                        </Link>
                      ) : (
                        <span>Ticket</span>
                      )}
                      {cliente && (
                        <>
                          <span aria-hidden="true"> · </span>
                          {cliente}
                        </>
                      )}
                      <span aria-hidden="true"> · </span>
                      {formatearFechaCorta(alerta.created_at)}
                      {estadoVisible && (
                        <>
                          <span aria-hidden="true"> · </span>
                          {estadoVisible}
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {evidencia.length > 0 && (
                      <IconActionButton
                        label="Ver evidencia"
                        icon={FileSearch}
                        disabled={ocupada}
                        onClick={() =>
                          onOpenEvidence({
                            title: alerta.title,
                            ticketId: alerta.ticket_id,
                            subtitle: ticket?.ticket_number
                              ? `${ticket.ticket_number}${cliente ? ` · ${cliente}` : ""}`
                              : (cliente ?? undefined),
                            occurredAt: alerta.created_at,
                            evidence: evidencia,
                            recommendation: alerta.recommendation,
                            description: alerta.description,
                          })
                        }
                      />
                    )}

                    {canManage && alerta.status === "new" && (
                      <IconActionButton
                        label="Reconocer alerta"
                        icon={Check}
                        tone="accent"
                        loading={pendiente?.id === alerta.id && pendiente.accion === "reconocer"}
                        disabled={ocupada}
                        onClick={() => void cambiarEstado(alerta.id, "acknowledged", "reconocer")}
                      />
                    )}

                    {canManage && alerta.status === "acknowledged" && (
                      <IconActionButton
                        label="Pasar a seguimiento"
                        icon={Play}
                        loading={pendiente?.id === alerta.id && pendiente.accion === "seguimiento"}
                        disabled={ocupada}
                        onClick={() => void cambiarEstado(alerta.id, "in_progress", "seguimiento")}
                      />
                    )}

                    {canManage && ["acknowledged", "in_progress"].includes(alerta.status) && (
                      <IconActionButton
                        label="Resolver alerta"
                        icon={CheckCheck}
                        tone="accent"
                        loading={pendiente?.id === alerta.id && pendiente.accion === "resolver"}
                        disabled={ocupada}
                        onClick={() => void cambiarEstado(alerta.id, "resolved", "resolver")}
                      />
                    )}

                    {canManage && ABIERTAS.has(alerta.status) && (
                      <IconActionButton
                        label="Descartar alerta"
                        icon={X}
                        tone="danger"
                        loading={pendiente?.id === alerta.id && pendiente.accion === "descartar"}
                        disabled={ocupada}
                        onClick={() => void cambiarEstado(alerta.id, "dismissed", "descartar")}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}

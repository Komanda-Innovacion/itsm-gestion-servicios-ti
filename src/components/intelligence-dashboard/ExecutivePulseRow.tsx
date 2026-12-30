import type { ReactNode } from "react";
import type { HelpdeskAnalytics } from "@/services/helpdeskAnalyticsService";
import type { SurveyStats } from "@/services/satisfactionSurveyService";
import type {
  CustomerExperienceOverview,
  CustomerExperienceRiskTicket,
} from "@/types/customerExperience";
import { KpiCard } from "./KpiCard";
import {
  contarCriticos,
  formatearEntero,
  formatearMTTR,
  formatearPorcentaje,
  formatearScore,
} from "./intelligenceFormat";

interface ExecutivePulseRowProps {
  helpdesk?: HelpdeskAnalytics;
  isLoadingHelpdesk: boolean;
  errorHelpdesk?: unknown;
  onRetryHelpdesk: () => void;
  overview?: CustomerExperienceOverview;
  isLoadingOverview: boolean;
  errorOverview?: unknown;
  onRetryOverview: () => void;
  riskTickets: CustomerExperienceRiskTicket[];
  isLoadingRisk: boolean;
  riskUnavailable: boolean;
  onRetryRisk: () => void;
  csat?: SurveyStats;
}

function DatoTooltip({ etiqueta, valor }: { etiqueta: string; valor: ReactNode }) {
  return (
    <p>
      <span className="text-slate-100">{etiqueta}:</span> {valor}
    </p>
  );
}

function TooltipSla({
  helpdesk,
  overview,
  csat,
}: {
  helpdesk?: HelpdeskAnalytics;
  overview?: CustomerExperienceOverview;
  csat?: SurveyStats;
}) {
  const correlacion = overview?.correlations;
  return (
    <>
      <p className="font-medium text-slate-100">Cumplimiento SLA</p>
      <p>Usa solo el periodo seleccionado; no aplica filtros de experiencia.</p>
      {helpdesk ? (
        <>
          <DatoTooltip
            etiqueta="SLA de respuesta"
            valor={`${formatearPorcentaje(helpdesk.slaResponseRate)}${
              helpdesk.slaMedibles ? ` · ${formatearEntero(helpdesk.slaMedibles.respuesta)} medibles` : ""
            }`}
          />
          <DatoTooltip
            etiqueta="SLA de resolución"
            valor={`${formatearPorcentaje(helpdesk.slaResolutionRate)}${
              helpdesk.slaMedibles ? ` · ${formatearEntero(helpdesk.slaMedibles.resolucion)} medibles` : ""
            }`}
          />
          <DatoTooltip etiqueta="MTTR" valor={formatearMTTR(helpdesk.mttrMinutes)} />
          {csat && csat.totalSurveys > 0 && (
            <DatoTooltip
              etiqueta="CSAT"
              valor={`${csat.csatScore}% · ${formatearEntero(csat.totalSurveys)} encuestas`}
            />
          )}
        </>
      ) : (
        <p>Sin datos operativos para el periodo.</p>
      )}
      {correlacion && (
        <div className="border-t border-white/[0.08] pt-1.5">
          <p className="font-medium text-slate-100">SLA y sentimiento negativo</p>
          <p>
            Con SLA vencido: {formatearPorcentaje(correlacion.sla_vs_sentiment.breached_negative_pct)}{" "}
            ({correlacion.sla_vs_sentiment.breached_negative ?? 0}/
            {correlacion.sla_vs_sentiment.breached_analyzed} con análisis).
          </p>
          <p>
            Con SLA cumplido: {formatearPorcentaje(correlacion.sla_vs_sentiment.ok_negative_pct)} (
            {correlacion.sla_vs_sentiment.ok_negative ?? 0}/
            {correlacion.sla_vs_sentiment.ok_analyzed}).
          </p>
          <p className="text-slate-400">
            Comparación descriptiva de una muestra pequeña; no implica causalidad.
          </p>
        </div>
      )}
    </>
  );
}

export function ExecutivePulseRow({
  helpdesk,
  isLoadingHelpdesk,
  errorHelpdesk,
  onRetryHelpdesk,
  overview,
  isLoadingOverview,
  errorOverview,
  onRetryOverview,
  riskTickets,
  isLoadingRisk,
  riskUnavailable,
  onRetryRisk,
  csat,
}: ExecutivePulseRowProps) {
  const errorOps = Boolean(errorHelpdesk) && !helpdesk;
  const errorExp = Boolean(errorOverview) && !overview;
  const criticos = contarCriticos(riskTickets);
  const etiquetaCriticos =
    isLoadingRisk || riskUnavailable ? "—" : formatearEntero(criticos);
  const sufijoCritico = etiquetaCriticos === "1" ? "crítico" : "críticos";
  const sentimiento = overview?.customer_sentiment;
  const frustracion = formatearPorcentaje(sentimiento?.frustration_index);
  const score = sentimiento?.avg_sentiment_score ?? null;
  const scoreDisponible = typeof score === "number" && Number.isFinite(score);

  const reintentarFilaOperativa = () => {
    onRetryHelpdesk();
    if (riskUnavailable) onRetryRisk();
  };
  const reintentarFilaExperiencia = () => {
    onRetryOverview();
    if (riskUnavailable) onRetryRisk();
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label="Tickets abiertos"
        value={isLoadingHelpdesk ? "—" : formatearEntero(helpdesk?.backlog)}
        subline={`${formatearEntero(helpdesk?.ticketsThisMonth)} este mes`}
        tooltipLabel="Explicar tickets abiertos"
        tooltip={
          <>
            <p className="font-medium text-slate-100">Tickets abiertos y backlog</p>
            <p>
              Backlog actual de tickets sin cerrar y tickets creados en el periodo seleccionado.
            </p>
            <p className="text-slate-400">No aplica filtros de experiencia.</p>
          </>
        }
        isLoading={isLoadingHelpdesk}
        error={errorOps}
        onRetry={reintentarFilaOperativa}
      />

      <KpiCard
        label="En riesgo de experiencia"
        value={isLoadingOverview ? "—" : formatearEntero(overview?.experience.risky_tickets)}
        subline={
          isLoadingOverview
            ? "—"
            : `${etiquetaCriticos} ${sufijoCritico} · Frustración ${frustracion}`
        }
        tooltipLabel="Explicar riesgo de experiencia"
        tooltip={
          <>
            <p className="font-medium text-slate-100">Tickets en riesgo de experiencia</p>
            <p>
              Tickets con señales de frustración, sentimiento negativo, deterioro o brechas de
              comunicación. Aplica los filtros de experiencia.
            </p>
            <p className="text-slate-400">
              El conteo de críticos se calcula sobre los primeros 50 casos de la lista de
              seguimiento.
            </p>
            {overview && (
              <p>
                Clientes con señales de riesgo:{" "}
                {formatearEntero(overview.experience.clients_at_risk)}.
              </p>
            )}
          </>
        }
        isLoading={isLoadingOverview}
        error={errorExp}
        onRetry={reintentarFilaExperiencia}
      />

      <KpiCard
        label="Cumplimiento SLA"
        value={
          isLoadingHelpdesk || helpdesk?.slaMedibles?.respuesta === 0
            ? "—"
            : formatearPorcentaje(helpdesk?.slaResponseRate)
        }
        subline={`Respuesta · MTTR ${formatearMTTR(helpdesk?.mttrMinutes)}`}
        tooltipLabel="Explicar cumplimiento SLA"
        tooltip={<TooltipSla helpdesk={helpdesk} overview={overview} csat={csat} />}
        isLoading={isLoadingHelpdesk}
        error={errorOps}
        onRetry={reintentarFilaOperativa}
      />

      <KpiCard
        label="Sentimiento promedio"
        value={isLoadingOverview ? "—" : formatearScore(score)}
        suffix={!isLoadingOverview && scoreDisponible ? "/100" : undefined}
        subline={`${formatearEntero(sentimiento?.analyzed)} analizadas`}
        tooltipLabel="Explicar sentimiento promedio"
        tooltip={
          <>
            <p className="font-medium text-slate-100">Sentimiento promedio del cliente</p>
            <p>
              Score promedio 0–100 de los mensajes de cliente analizados en el periodo. Aplica los
              filtros de experiencia.
            </p>
            {overview && (
              <>
                <p>
                  Cobertura: {overview.coverage.customer.analyzed} de{" "}
                  {overview.coverage.customer.eligible} elegibles (
                  {formatearPorcentaje(overview.coverage.customer.coverage_pct)}).
                </p>
                <p>
                  Frustración alta o crítica: {formatearEntero(sentimiento?.high_frustration)} (
                  {frustracion}).
                </p>
              </>
            )}
          </>
        }
        isLoading={isLoadingOverview}
        error={errorExp}
        onRetry={reintentarFilaExperiencia}
      />
    </div>
  );
}

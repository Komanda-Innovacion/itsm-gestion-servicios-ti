import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Brain, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useModules } from "@/hooks/useModules";
import {
  useCustomerExperienceFilterOptions,
  useCustomerExperienceOverview,
  useCustomerExperienceRiskTickets,
  useCustomerExperienceTrends,
} from "@/hooks/useCustomerExperienceAnalytics";
import { useCustomerExperienceAlerts } from "@/hooks/useCustomerExperienceAlerts";
import { CommunicationFilters } from "./CommunicationFilters";
import { CustomerExperienceOverview } from "./CustomerExperienceOverview";
import { SentimentDistribution } from "./SentimentDistribution";
import { SentimentTrendChart } from "./SentimentTrendChart";
import { CommunicationQuality } from "./CommunicationQuality";
import { CustomerRiskList } from "./CustomerRiskList";
import { ExperienceAlerts } from "./ExperienceAlerts";
import { IntelligenceCopilot } from "./IntelligenceCopilot";
import { InteractionEvidenceDialog, type EvidenceDialogData } from "./InteractionEvidenceDialog";
import { HelpdeskOperationalKPIs } from "@/components/dashboard/helpdesk/HelpdeskOperationalKPIs";
import { HelpdeskQualityKPIs } from "@/components/dashboard/helpdesk/HelpdeskQualityKPIs";
import {
  CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  type CustomerExperienceFilterState,
} from "@/types/customerExperience";
import { construirRangoExperiencia } from "@/services/customerExperienceService";
import { calculateHelpdeskAnalytics } from "@/services/helpdeskAnalyticsService";
import { satisfactionSurveyService } from "@/services/satisfactionSurveyService";

export function IntelligenceDashboardHome() {
  const { canViewIntelligence, canEdit } = useAuth();
  const { cargando: cargandoModulos, estaHabilitado } = useModules();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<CustomerExperienceFilterState>({
    ...CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  });
  const [actualizando, setActualizando] = useState(false);
  const [evidencia, setEvidencia] = useState<EvidenceDialogData | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);

  const helpdeskHabilitado = !cargandoModulos && estaHabilitado("helpdesk");
  const activo = canViewIntelligence && helpdeskHabilitado;

  const rango = useMemo(() => construirRangoExperiencia(filters), [filters]);
  const fechaInicio = useMemo(() => format(new Date(rango.from), "yyyy-MM-dd"), [rango.from]);
  const fechaFin = useMemo(() => format(new Date(rango.to), "yyyy-MM-dd"), [rango.to]);

  const optionsQuery = useCustomerExperienceFilterOptions(activo);
  const overviewQuery = useCustomerExperienceOverview(filters, activo);
  const trendsQuery = useCustomerExperienceTrends(filters, activo);
  const riskQuery = useCustomerExperienceRiskTickets(filters, activo, 50);
  const alertsQuery = useCustomerExperienceAlerts(filters, activo);

  const {
    data: helpdeskAnalytics,
    isLoading: cargandoHelpdesk,
    isFetching: actualizandoHelpdesk,
    error: errorHelpdesk,
  } = useQuery({
    queryKey: ["intelligence-helpdesk-analytics", fechaInicio, fechaFin],
    queryFn: () => calculateHelpdeskAnalytics({ startDate: fechaInicio, endDate: fechaFin }),
    enabled: activo,
    staleTime: 120_000,
    retry: 1,
  });

  const { data: csatStats } = useQuery({
    queryKey: ["intelligence-csat", fechaInicio, fechaFin],
    queryFn: () => satisfactionSurveyService.getSurveyStats(fechaInicio, fechaFin),
    enabled: activo,
    staleTime: 120_000,
    retry: 1,
  });

  if (!canViewIntelligence || cargandoModulos || !helpdeskHabilitado) {
    return null;
  }

  const refrescar = async () => {
    setActualizando(true);
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["customer-experience"] }),
      queryClient.invalidateQueries({ queryKey: ["intelligence-helpdesk-analytics"] }),
      queryClient.invalidateQueries({ queryKey: ["intelligence-csat"] }),
    ]);
    setTimeout(() => setActualizando(false), 600);
  };

  const abrirEvidencia = (data: EvidenceDialogData) => {
    setEvidencia(data);
    setDialogoAbierto(true);
  };

  const overview = overviewQuery.data;
  const trends = trendsQuery.data ?? [];
  const riskTickets = riskQuery.data ?? [];
  const alerts = alertsQuery.data ?? [];

  return (
    <section className="space-y-6" aria-label="Komanda Intelligence Dashboard">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-2.5">
            <Brain className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              Komanda Intelligence Dashboard
            </h2>
            <p className="type-meta">
              Inteligencia ejecutiva, operativa y de experiencia del cliente · Customer Experience
              &amp; Communication Intelligence
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={refrescar}
          disabled={actualizando || actualizandoHelpdesk}
          className="shrink-0 gap-2"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${actualizando ? "animate-spin" : ""}`} />
          Actualizar inteligencia
        </Button>
      </div>

      <CommunicationFilters
        filters={filters}
        onChange={setFilters}
        options={optionsQuery.data}
      />

      <div className="space-y-3">
        <h3 className="type-section-title">Resumen ejecutivo de experiencia</h3>
        <CustomerExperienceOverview
          overview={overview}
          isLoading={overviewQuery.isLoading}
          error={overviewQuery.error}
          onRetry={() => overviewQuery.refetch()}
        />
      </div>

      <div className="space-y-3">
        <h3 className="type-section-title">Salud operativa del servicio</h3>
        {cargandoHelpdesk ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="instrument-panel h-48 animate-pulse" />
            <div className="instrument-panel h-48 animate-pulse" />
          </div>
        ) : errorHelpdesk || !helpdeskAnalytics ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              No se pudieron calcular los indicadores operativos del Help Desk para el periodo.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            <HelpdeskOperationalKPIs
              totalTickets={helpdeskAnalytics.totalTickets}
              ticketsToday={helpdeskAnalytics.ticketsToday}
              ticketsThisWeek={helpdeskAnalytics.ticketsThisWeek}
              ticketsThisMonth={helpdeskAnalytics.ticketsThisMonth}
              ticketsResolved={helpdeskAnalytics.ticketsResolved}
              ticketsResolvedThisMonth={helpdeskAnalytics.ticketsResolvedThisMonth}
              backlog={helpdeskAnalytics.backlog}
              mttrMinutes={helpdeskAnalytics.mttrMinutes}
              mttaSeconds={helpdeskAnalytics.mttaSeconds}
              trends={helpdeskAnalytics.trends}
            />
            <HelpdeskQualityKPIs
              slaResponseRate={helpdeskAnalytics.slaResponseRate}
              slaResolutionRate={helpdeskAnalytics.slaResolutionRate}
              slaMedibles={helpdeskAnalytics.slaMedibles}
              reopenedTickets={helpdeskAnalytics.reopenedTickets}
              reopenRate={helpdeskAnalytics.reopenRate}
              reopenedDetails={helpdeskAnalytics.reopenedTicketDetails}
              csatScore={csatStats?.csatScore ?? 0}
              csatTotalSurveys={csatStats?.totalSurveys ?? 0}
              csatAverageRating={csatStats?.averageRating ?? 0}
              dateRange={{ startDate: fechaInicio, endDate: fechaFin }}
              trends={{
                slaResponseRate: helpdeskAnalytics.trends.slaResponseRate,
                slaResolutionRate: helpdeskAnalytics.trends.slaResolutionRate,
                reopenedTickets: helpdeskAnalytics.trends.reopenedTickets,
              }}
            />
            <p className="type-meta">
              Los indicadores operativos usan el periodo seleccionado. Los filtros de cliente,
              sucursal, agente, canal y sentimiento aplican a los widgets de experiencia.
            </p>
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SentimentDistribution
          distribution={
            overview?.customer_sentiment.distribution ?? {
              positive: 0,
              neutral: 0,
              negative: 0,
              mixed: 0,
              undetermined: 0,
            }
          }
          percentages={
            overview?.customer_sentiment.distribution_pct ?? {
              positive: null,
              neutral: null,
              negative: null,
              mixed: null,
              undetermined: null,
            }
          }
          analyzed={overview?.customer_sentiment.analyzed ?? 0}
          eligible={overview?.coverage.customer.eligible ?? 0}
          coveragePct={overview?.coverage.customer.coverage_pct ?? null}
          avgSentimentScore={overview?.customer_sentiment.avg_sentiment_score ?? null}
          frustrationIndex={overview?.customer_sentiment.frustration_index ?? null}
          highFrustration={overview?.customer_sentiment.high_frustration ?? 0}
        />
        <SentimentTrendChart trends={trends} />
      </div>

      {overview && (
        <CommunicationQuality
          calidad={overview.agent_communication}
          cobertura={overview.coverage.agent}
        />
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <CustomerRiskList
          tickets={riskTickets}
          isLoading={riskQuery.isLoading}
          error={riskQuery.error}
          onRetry={() => riskQuery.refetch()}
          onOpenEvidence={abrirEvidencia}
        />
        <div className="space-y-4">
          <ExperienceAlerts
            alerts={alerts}
            isLoading={alertsQuery.isLoading}
            error={alertsQuery.error}
            onRetry={() => alertsQuery.refetch()}
            canManage={canEdit}
            onOpenEvidence={abrirEvidencia}
          />
          <IntelligenceCopilot filters={filters} />
        </div>
      </div>

      <InteractionEvidenceDialog
        open={dialogoAbierto}
        onOpenChange={setDialogoAbierto}
        data={evidencia}
      />
    </section>
  );
}

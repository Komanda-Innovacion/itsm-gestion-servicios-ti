import { useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useModules } from "@/hooks/useModules";
import {
  useCustomerExperienceFilterOptions,
  useCustomerExperienceOverview,
  useCustomerExperienceRiskTickets,
  useCustomerExperienceTrends,
} from "@/hooks/useCustomerExperienceAnalytics";
import { useCustomerExperienceAlerts } from "@/hooks/useCustomerExperienceAlerts";
import {
  CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  type CustomerExperienceFilterState,
} from "@/types/customerExperience";
import { construirRangoExperiencia } from "@/services/customerExperienceService";
import { calculateHelpdeskAnalytics } from "@/services/helpdeskAnalyticsService";
import { satisfactionSurveyService } from "@/services/satisfactionSurveyService";
import { IntelligenceHeader } from "./IntelligenceHeader";
import { ExecutivePulseRow } from "./ExecutivePulseRow";
import { SentimentDistribution } from "./SentimentDistribution";
import { SentimentTrendChart } from "./SentimentTrendChart";
import { CustomerRiskList } from "./CustomerRiskList";
import { ExperienceAlerts } from "./ExperienceAlerts";
import { CommunicationQuality } from "./CommunicationQuality";
import { IntelligenceCopilot } from "./IntelligenceCopilot";
import { InteractionEvidenceDialog, type EvidenceDialogData } from "./InteractionEvidenceDialog";
import "./intelligence.css";

export function IntelligenceDashboardHome({ children }: { children?: ReactNode }) {
  const { canViewIntelligence, canEdit, profile } = useAuth();
  const { cargando: cargandoModulos, estaHabilitado } = useModules();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<CustomerExperienceFilterState>({
    ...CUSTOMER_EXPERIENCE_FILTROS_INICIALES,
  });
  const [actualizando, setActualizando] = useState(false);
  const [evidencia, setEvidencia] = useState<EvidenceDialogData | null>(null);
  const [dialogoAbierto, setDialogoAbierto] = useState(false);
  const [copilotoAbierto, setCopilotoAbierto] = useState(false);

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
    refetch: refetchHelpdesk,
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
    // El header único sustituye al del panel legado; refresca todas las consultas de la página.
    await queryClient.invalidateQueries();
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
  const refreshing = actualizando || actualizandoHelpdesk;

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Komanda Intelligence"
    >
      <IntelligenceHeader
        filters={filters}
        onChangeFilters={setFilters}
        onPeriodChange={(periodDays) => setFilters((previos) => ({ ...previos, periodDays }))}
        options={optionsQuery.data}
        overview={overview}
        isLoadingOverview={overviewQuery.isLoading}
        onRefresh={() => void refrescar()}
        refreshing={refreshing}
        onOpenCopilot={() => setCopilotoAbierto(true)}
        nombreUsuario={profile?.full_name}
      />

      <ExecutivePulseRow
        helpdesk={helpdeskAnalytics}
        isLoadingHelpdesk={cargandoHelpdesk}
        errorHelpdesk={errorHelpdesk}
        onRetryHelpdesk={() => void refetchHelpdesk()}
        overview={overview}
        isLoadingOverview={overviewQuery.isLoading}
        errorOverview={overviewQuery.error}
        onRetryOverview={() => void overviewQuery.refetch()}
        riskTickets={riskTickets}
        isLoadingRisk={riskQuery.isLoading}
        riskUnavailable={Boolean(riskQuery.error)}
        onRetryRisk={() => void riskQuery.refetch()}
        csat={csatStats}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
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
            isLoading={overviewQuery.isLoading}
            error={overviewQuery.error}
            onRetry={() => void overviewQuery.refetch()}
          />
        </div>
        <div className="min-w-0 lg:col-span-7">
          <SentimentTrendChart
            trends={trends}
            isLoading={trendsQuery.isLoading}
            error={trendsQuery.error}
            onRetry={() => void trendsQuery.refetch()}
            slaResponseRate={helpdeskAnalytics?.slaResponseRate ?? null}
            slaResolutionRate={helpdeskAnalytics?.slaResolutionRate ?? null}
            slaLoading={cargandoHelpdesk}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <CustomerRiskList
            tickets={riskTickets}
            isLoading={riskQuery.isLoading}
            error={riskQuery.error}
            onRetry={() => void riskQuery.refetch()}
            onOpenEvidence={abrirEvidencia}
          />
        </div>
        <div className="min-w-0 lg:col-span-4">
          <ExperienceAlerts
            alerts={alerts}
            isLoading={alertsQuery.isLoading}
            error={alertsQuery.error}
            onRetry={() => void alertsQuery.refetch()}
            canManage={canEdit}
            onOpenEvidence={abrirEvidencia}
          />
        </div>
        <div className="min-w-0 lg:col-span-3">
          <CommunicationQuality
            calidad={overview?.agent_communication}
            cobertura={overview?.coverage.agent}
            isLoading={overviewQuery.isLoading}
            error={overviewQuery.error}
            onRetry={() => void overviewQuery.refetch()}
          />
        </div>
      </div>

      {children ? <div className="pt-2">{children}</div> : null}

      <IntelligenceCopilot
        filters={filters}
        options={optionsQuery.data}
        open={copilotoAbierto}
        onOpenChange={setCopilotoAbierto}
      />

      <InteractionEvidenceDialog
        open={dialogoAbierto}
        onOpenChange={setDialogoAbierto}
        data={evidencia}
      />
    </section>
  );
}

import React, { useState, useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle,
  Clock,
  Database,
  DollarSign,
  ShoppingCart,
  CreditCard,
  BarChart3,
  Printer,
  Wrench,
  Monitor,
} from "lucide-react";
import { DateRange } from "react-day-picker";
import { startOfMonth, endOfMonth, format } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import "@/components/intelligence-dashboard/intelligence.css";
import StatCards from "@/components/dashboard/StatCards";
import DateRangeSelector from "@/components/dashboard/DateRangeSelector";
import EquipmentByTypeCard from "@/components/dashboard/EquipmentByTypeCard";
import EquipmentByBusinessCard from "@/components/dashboard/EquipmentByBusinessCard";
import MonthlyPurchasesByBUCard from "@/components/dashboard/MonthlyPurchasesByBUCard";
import MonthlySpendingByAssetTypeCard from "@/components/dashboard/MonthlySpendingByAssetTypeCard";
import PurchaseFrequencyByBUCard from "@/components/dashboard/PurchaseFrequencyByBUCard";
import PurchasesBySupplierCard from "@/components/dashboard/PurchasesBySupplierCard";
import RecentAssetsTable from "@/components/dashboard/RecentAssetsTable";
import MonthlyPurchaseTrendCard from "@/components/dashboard/MonthlyPurchaseTrendCard";
import MonthlyInvestmentTrendCard from "@/components/dashboard/MonthlyInvestmentTrendCard";

import AvgCostPerPurchaseByBUCard from "@/components/dashboard/AvgCostPerPurchaseByBUCard";
import AssetTypesByBUCard from "@/components/dashboard/AssetTypesByBUCard";
import TonerEfficiencyIndex from "@/components/dashboard/toner/TonerEfficiencyIndex";
import TonerGeneralSummary from "@/components/dashboard/toner/TonerGeneralSummary";
import TonerBusinessUnits from "@/components/dashboard/toner/TonerBusinessUnits";
import TonerMaintenance from "@/components/dashboard/toner/TonerMaintenance";
import TonerFinancialEfficiency from "@/components/dashboard/toner/TonerFinancialEfficiency";
import RecentTonersTable from "@/components/dashboard/RecentTonersTable";
import { HelpdeskOperationalKPIs } from "@/components/dashboard/helpdesk/HelpdeskOperationalKPIs";
import { HelpdeskQualityKPIs } from "@/components/dashboard/helpdesk/HelpdeskQualityKPIs";
import { HelpdeskCategoryCharts } from "@/components/dashboard/helpdesk/HelpdeskCategoryCharts";
import { HelpdeskAgentPerformance } from "@/components/dashboard/helpdesk/HelpdeskAgentPerformance";
import { HelpdeskTrendCharts } from "@/components/dashboard/helpdesk/HelpdeskTrendCharts";
import TicketHeatmapCard from "@/components/dashboard/helpdesk/TicketHeatmapCard";
import HelpdeskFunnelCard from "@/components/dashboard/helpdesk/HelpdeskFunnelCard";
import UBComparisonRadarCard from "@/components/dashboard/helpdesk/UBComparisonRadarCard";
import TicketStatusEvolutionCard from "@/components/dashboard/helpdesk/TicketStatusEvolutionCard";
import RankingsCard from "@/components/dashboard/helpdesk/RankingsCard";
import SLAGaugeCard from "@/components/dashboard/helpdesk/SLAGaugeCard";
import InvestmentTreemapCard from "@/components/dashboard/InvestmentTreemapCard";
import CostVolumeUptimeBubbleCard from "@/components/dashboard/CostVolumeUptimeBubbleCard";
import SatisfactionLikertCard from "@/components/dashboard/SatisfactionLikertCard";
import PurchaseForecastCard from "@/components/dashboard/PurchaseForecastCard";
import EquipmentHierarchyCard from "@/components/dashboard/EquipmentHierarchyCard";
import KPICorrelationMatrixCard from "@/components/dashboard/KPICorrelationMatrixCard";
import AnomalyDetectionCard from "@/components/dashboard/AnomalyDetectionCard";
import TicketFlowSankeyCard from "@/components/dashboard/helpdesk/TicketFlowSankeyCard";
import MaintenanceGanttCard from "@/components/dashboard/maintenance/MaintenanceGanttCard";
import TransferReportsCard from "@/components/dashboard/TransferReportsCard";
import { HelpdeskSkeleton } from "@/components/dashboard/helpdesk/HelpdeskSkeleton";
import { MaintenanceOperationalKPIs } from "@/components/dashboard/maintenance/MaintenanceOperationalKPIs";
import { MaintenanceQualityIndicators } from "@/components/dashboard/maintenance/MaintenanceQualityIndicators";
import { MaintenanceTrendCharts } from "@/components/dashboard/maintenance/MaintenanceTrendCharts";
import { MaintenanceDistributionCharts } from "@/components/dashboard/maintenance/MaintenanceDistributionCharts";
import { MaintenanceQualityAnalysis } from "@/components/dashboard/maintenance/MaintenanceQualityAnalysis";
import { MaintenancePerformanceCharts } from "@/components/dashboard/maintenance/MaintenancePerformanceCharts";

import {
  fetchAssetStatsWithTrends,
  fetchRecentAssets,
  fetchEquipmentByType,
  fetchEquipmentByBusiness,
} from "@/services/assetService";

import { fetchTonerTrackingRecords } from "@/services/tonerTrackingService";

import {
  fetchMonthlyStatsWithTrends,
  fetchMonthlyPurchasesByBU,
  fetchMonthlySpendingByAssetType,
  fetchPurchaseFrequencyByBU,
  fetchPurchasesBySupplier,
} from "@/services/purchaseStatsService";

import {
  fetchMonthlyPurchaseTrend,
  fetchMonthlyInvestmentTrend,
  fetchInvestmentPercentageByBU,
  fetchAvgCostPerPurchaseByBU,
  fetchAssetTypesByBU,
} from "@/services/purchaseAnalyticsService";

import { calculateTonerAnalytics } from "@/services/tonerAnalyticsService";
import { useExtendedKpis, useBuCoverage, useComplianceData } from "@/hooks/useEndpointAnalytics";
import {
  OsDonutCard,
  BuCoverageCard,
  ComplianceStackedCard,
} from "@/components/endpoints/analytics/AnalyticsCards";
import { classifyOs } from "@/services/endpointAnalyticsService";
import { useAnalyticsEndpoints } from "@/hooks/useEndpointAnalytics";
import {
  calculateHelpdeskAnalytics,
  HelpdeskAnalyticsFilters,
} from "@/services/helpdeskAnalyticsService";
import { satisfactionSurveyService } from "@/services/satisfactionSurveyService";
import { calculateMaintenanceAnalytics } from "@/services/maintenanceStatsService";
import { calculatePurchaseForecast, detectAnomalies } from "@/services/predictionService";
import { useModules } from "@/hooks/useModules";
import { pestanasEstadisticasHabilitadas } from "@/config/modules";

/** Resumen de endpoints dentro de Estadísticas: KPIs + OS + cobertura + cumplimiento.
 *  Reutiliza los mismos hooks/cards del módulo (sin queries duplicadas de lógica). */
const EndpointsSummaryTab: React.FC = () => {
  const { data: kpis, isLoading: kLoading } = useExtendedKpis();
  const { data: endpoints } = useAnalyticsEndpoints();
  const { data: coverage } = useBuCoverage();
  const { data: compliance } = useComplianceData();

  const osData = (endpoints ?? []).reduce<{ name: string; value: number }[]>((acc, e) => {
    const k = classifyOs(e.os_name);
    const f = acc.find((a) => a.name === k);
    if (f) f.value++;
    else acc.push({ name: k, value: 1 });
    return acc;
  }, []);

  const stats = [
    {
      id: "ep-total",
      title: "Agentes activos",
      value: kpis?.total ?? 0,
      icon: Monitor,
      change: kpis?.deltas.total ?? null,
      color: "text-sky-500",
      section: "equipment" as const,
    },
    {
      id: "ep-cov",
      title: "Cobertura del agente",
      value: kpis?.coveragePct == null ? "—" : `${kpis.coveragePct}%`,
      icon: Database,
      change: null,
      color: "text-violet-500",
      section: "equipment" as const,
    },
    {
      id: "ep-comp",
      title: "Cumplimiento updates",
      value: kpis?.compliancePct == null ? "—" : `${kpis.compliancePct}%`,
      icon: CheckCircle,
      change: null,
      color: "text-green-500",
      section: "equipment" as const,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 p-4 rounded-xl bg-primary/5 border border-primary/10">
        <div className="p-2 rounded-lg bg-primary/10">
          <Monitor className="h-5 w-5 text-primary" />
        </div>
        <div className="flex-1">
          <p className="font-medium">Resumen de Endpoints</p>
          <p className="type-meta">
            Vista ejecutiva. El análisis técnico completo está en Gestión de Endpoints.
          </p>
        </div>
        <a href="/endpoints" className="text-sm font-medium text-primary hover:underline">
          Abrir módulo →
        </a>
      </div>
      {kLoading ? (
        <div className="h-24 border rounded-xl animate-pulse" />
      ) : (
        <StatCards stats={stats} />
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <OsDonutCard data={osData} to="/endpoints/estadisticas?tab=inventario" />
        <BuCoverageCard data={(coverage ?? []) as never} />
      </div>
      <ComplianceStackedCard data={(compliance ?? []) as never} />
    </div>
  );
};

const Statistics: React.FC = () => {
  const today = new Date();
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(today),
    to: endOfMonth(today),
  });

  const formattedDateRange = useMemo(() => {
    if (!dateRange?.from || !dateRange?.to) {
      return {
        startDate: format(startOfMonth(today), "yyyy-MM-dd"),
        endDate: format(endOfMonth(today), "yyyy-MM-dd"),
      };
    }
    return {
      startDate: format(dateRange.from, "yyyy-MM-dd"),
      endDate: format(dateRange.to, "yyyy-MM-dd"),
    };
  }, [dateRange]);

  // Cada pestaña solo se muestra (y solo se consultan sus datos) si su módulo
  // está habilitado en Configuración → Módulos. Mientras esa configuración
  // carga no se muestra ni se consulta nada; si la lectura falla,
  // `estaHabilitado` es fail-open y todo se considera activo. Las
  // transferencias pertenecen a Inventario.
  const { mapa, cargando: cargandoModulos, estaHabilitado } = useModules();
  const modulosListos = !cargandoModulos;
  const mostrarCompras = modulosListos && estaHabilitado("compras");
  const mostrarInventario = modulosListos && estaHabilitado("inventario");
  const mostrarToner = modulosListos && estaHabilitado("toner");
  const mostrarHelpdesk = modulosListos && estaHabilitado("helpdesk");
  const mostrarMantenimiento = modulosListos && estaHabilitado("mantenimiento");
  const mostrarEndpoints = modulosListos && estaHabilitado("endpoints");
  const pestanasHabilitadas = pestanasEstadisticasHabilitadas(mapa);
  const [pestanaSeleccionada, setPestanaSeleccionada] = useState("helpdesk");
  const [pestanaHelpdesk, setPestanaHelpdesk] = useState("resumen");
  // Si la pestaña elegida quedó deshabilitada, se cae a la primera activa.
  const pestanaActiva = pestanasHabilitadas.some((pestana) => pestana.valor === pestanaSeleccionada)
    ? pestanaSeleccionada
    : (pestanasHabilitadas.find((pestana) => pestana.valor === "helpdesk")?.valor ??
      pestanasHabilitadas[0]?.valor ??
      "");

  // Queries de activos
  const {
    data: assetStats = {
      total: 0,
      active: 0,
      inactive: 0,
      totalChange: null,
      activeChange: null,
      inactiveChange: null,
    },
  } = useQuery({
    queryKey: ["assetStatsWithTrends", formattedDateRange],
    queryFn: () => fetchAssetStatsWithTrends(formattedDateRange),
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 2,
  });

  const { data: recentAssets = [] } = useQuery({
    queryKey: ["recentAssets", formattedDateRange],
    queryFn: () => fetchRecentAssets(formattedDateRange),
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 2,
  });

  const { data: equipmentByType = [] } = useQuery({
    queryKey: ["equipmentByType"],
    queryFn: fetchEquipmentByType,
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 5,
  });

  const { data: equipmentByBusiness = [] } = useQuery({
    queryKey: ["equipmentByBusiness"],
    queryFn: fetchEquipmentByBusiness,
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 5,
  });

  // Queries de compras
  const {
    data: monthlyStats = {
      totalInvestment: 0,
      purchaseCount: 0,
      averagePurchaseCost: 0,
      totalInvestmentChange: null,
      purchaseCountChange: null,
      averagePurchaseCostChange: null,
    },
  } = useQuery({
    queryKey: ["monthlyStatsWithTrends", formattedDateRange],
    queryFn: () => fetchMonthlyStatsWithTrends(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  const { data: monthlyPurchasesByBU = [] } = useQuery({
    queryKey: ["monthlyPurchasesByBU", formattedDateRange],
    queryFn: () => fetchMonthlyPurchasesByBU(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  const { data: monthlySpendingByAssetType = [] } = useQuery({
    queryKey: ["monthlySpendingByAssetType", formattedDateRange],
    queryFn: () => fetchMonthlySpendingByAssetType(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  const { data: purchaseFrequencyByBU = [] } = useQuery({
    queryKey: ["purchaseFrequencyByBU", formattedDateRange],
    queryFn: () => fetchPurchaseFrequencyByBU(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  const { data: purchasesBySupplier = [] } = useQuery({
    queryKey: ["purchasesBySupplier", formattedDateRange],
    queryFn: () => fetchPurchasesBySupplier(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  const { data: monthlyPurchaseTrend = [] } = useQuery({
    queryKey: ["monthlyPurchaseTrend", formattedDateRange],
    queryFn: () => fetchMonthlyPurchaseTrend(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 10,
  });

  const { data: monthlyInvestmentTrend = [] } = useQuery({
    queryKey: ["monthlyInvestmentTrend", formattedDateRange],
    queryFn: () => fetchMonthlyInvestmentTrend(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 10,
  });

  const { data: investmentPercentageByBU = [] } = useQuery({
    queryKey: ["investmentPercentageByBU", formattedDateRange],
    queryFn: () => fetchInvestmentPercentageByBU(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  const {
    data: avgCostPerPurchaseByBU = {
      businessUnits: [],
      overallAverage: 0,
    },
  } = useQuery({
    queryKey: ["avgCostPerPurchaseByBU", formattedDateRange],
    queryFn: () => fetchAvgCostPerPurchaseByBU(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  const {
    data: assetTypesByBU = {
      data: [],
      assetTypes: [],
      assetTypeColors: {},
    },
  } = useQuery({
    queryKey: ["assetTypesByBU", formattedDateRange],
    queryFn: () => fetchAssetTypesByBU(formattedDateRange),
    // Se muestra en la pestaña Inventario, pero su fuente es Compras.
    enabled: mostrarInventario && mostrarCompras,
    staleTime: 1000 * 60 * 2,
  });

  // Queries de tóner - Analytics completos
  const {
    data: tonerAnalytics,
    isLoading: isTonerAnalyticsLoading,
    refetch: refetchTonerAnalytics,
  } = useQuery({
    queryKey: ["tonerAnalytics", "all-time"],
    queryFn: calculateTonerAnalytics,
    enabled: mostrarToner,
    staleTime: 1000 * 60 * 5, // 5 minutos - tiempo antes de considerar datos obsoletos
    refetchOnMount: "always", // Siempre actualizar al montar
    refetchOnWindowFocus: true, // Actualizar al volver a la ventana
    refetchInterval: 1000 * 60 * 5, // Actualizar cada 5 minutos automáticamente
  });

  // Query para últimos tóners comprados
  const { data: recentToners = [], refetch: refetchRecentToners } = useQuery({
    queryKey: ["recentToners", "all-time"],
    queryFn: () => fetchTonerTrackingRecords(),
    enabled: mostrarToner,
    staleTime: 1000 * 60 * 5, // 5 minutos
    refetchOnMount: "always",
  });

  // Queries de Help Desk Analytics - with date filters
  const helpdeskFilters: HelpdeskAnalyticsFilters = useMemo(
    () => ({
      startDate: formattedDateRange.startDate,
      endDate: formattedDateRange.endDate,
    }),
    [formattedDateRange],
  );

  const {
    data: helpdeskAnalytics,
    isLoading: isHelpdeskLoading,
    isFetching: isHelpdeskFetching,
    refetch: refetchHelpdesk,
  } = useQuery({
    queryKey: ["helpdeskAnalytics", helpdeskFilters],
    queryFn: () => calculateHelpdeskAnalytics(helpdeskFilters),
    enabled: mostrarHelpdesk,
    staleTime: 1000 * 60 * 5, // 5 minutos - datos considerados frescos
    gcTime: 1000 * 60 * 30, // 30 minutos en caché
    // Refrescar siempre al entrar para reflejar cambios recientes de pólizas/SLA.
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    placeholderData: (previousData) => previousData, // Mantener datos anteriores mientras carga
  });

  // Query para estadísticas de mantenimiento
  const {
    data: maintenanceAnalytics,
    isLoading: isMaintenanceLoading,
    isFetching: isMaintenanceFetching,
    refetch: refetchMaintenance,
  } = useQuery({
    queryKey: ["maintenanceAnalytics", formattedDateRange],
    queryFn: () => calculateMaintenanceAnalytics(formattedDateRange),
    enabled: mostrarMantenimiento,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    placeholderData: (previousData) => previousData,
  });

  // Query para estadísticas de satisfacción (CSAT)
  const { data: csatStats } = useQuery({
    queryKey: ["csatStats", formattedDateRange],
    queryFn: () =>
      satisfactionSurveyService.getSurveyStats(
        formattedDateRange.startDate,
        formattedDateRange.endDate,
      ),
    enabled: mostrarHelpdesk,
    staleTime: 1000 * 60 * 2,
  });

  // Query para forecasting de compras
  const {
    data: purchaseForecast = {
      data: [],
      trend: "stable",
      changePercent: 0,
      rSquared: 0,
      nextMonthPrediction: 0,
    },
  } = useQuery({
    queryKey: ["purchaseForecast"],
    queryFn: () => calculatePurchaseForecast(3),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 30,
  });

  // Query para detección de anomalías (compras)
  const { data: purchaseAnomalies = { anomalies: [], totalAnomalies: 0, averageDeviation: 0 } } =
    useQuery({
      queryKey: ["purchaseAnomalies"],
      queryFn: () => detectAnomalies("purchases"),
      enabled: mostrarCompras,
      staleTime: 1000 * 60 * 30,
    });

  // Query para detección de anomalías (tickets)
  const { data: ticketAnomalies = { anomalies: [], totalAnomalies: 0, averageDeviation: 0 } } =
    useQuery({
      queryKey: ["ticketAnomalies"],
      queryFn: () => detectAnomalies("tickets"),
      enabled: mostrarHelpdesk,
      staleTime: 1000 * 60 * 30,
    });

  // Query para tareas de mantenimiento (Gantt)
  const { data: maintenanceTasks = [] } = useQuery({
    queryKey: ["maintenanceTasks", formattedDateRange],
    queryFn: async () => {
      const { data } = await supabase
        .from("maintenance_records")
        .select(
          "id, title, description, assets!inner(description, serial_number), scheduled_date, completion_date, status, priority, maintenance_type",
        )
        .gte("scheduled_date", formattedDateRange.startDate)
        .lte("scheduled_date", formattedDateRange.endDate)
        .order("scheduled_date", { ascending: true })
        .limit(20);
      return (data || []).map((r: any) => ({
        id: r.id,
        title: r.title || r.description?.substring(0, 50) || "Sin título",
        assetDescription: r.assets?.description,
        startDate: r.scheduled_date,
        endDate: r.completion_date || r.scheduled_date,
        status: r.status || "pending",
        priority: r.priority || "media",
        type: r.maintenance_type === "preventivo" ? "preventivo" : "correctivo",
      }));
    },
    enabled: mostrarMantenimiento,
    staleTime: 1000 * 60 * 5,
  });

  // Query para detalles de encuestas de satisfacción
  const { data: surveyDetails = [] } = useQuery({
    queryKey: ["surveyDetails", formattedDateRange],
    queryFn: () =>
      satisfactionSurveyService.getSurveyDetails(
        formattedDateRange.startDate,
        formattedDateRange.endDate,
      ),
    enabled: mostrarHelpdesk,
    staleTime: 1000 * 60 * 2,
  });

  // Actualización automática en tiempo real para tóner
  useEffect(() => {
    if (!mostrarToner) return;

    const channel = supabase
      .channel("toner-tracking-changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "toner_tracking",
        },
        () => {
          // Refetch cuando hay cambios en toner_tracking
          refetchTonerAnalytics();
          refetchRecentToners();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [mostrarToner, refetchTonerAnalytics, refetchRecentToners]);

  // Estadísticas generales
  const generalStats = [
    {
      id: 1,
      title: "Total de Equipos",
      value: assetStats.total,
      icon: Database,
      change: assetStats.totalChange,
      color: "text-primary",
      section: "equipment" as const,
    },
    {
      id: 2,
      title: "Equipos Activos",
      value: assetStats.active,
      icon: CheckCircle,
      change: assetStats.activeChange,
      color: "text-accent",
      section: "equipment" as const,
    },
    {
      id: 3,
      title: "Equipos Inactivos",
      value: assetStats.inactive,
      icon: Clock,
      change: assetStats.inactiveChange,
      color: "text-muted-foreground",
      section: "equipment" as const,
    },
  ];

  // Estadísticas de compras
  const purchaseStats = [
    {
      id: 4,
      title: "Inversión en el Periodo",
      value: `$${monthlyStats.totalInvestment.toLocaleString()}`,
      icon: DollarSign,
      change: monthlyStats.totalInvestmentChange,
      color: "text-green-500",
      section: "financial" as const,
    },
    {
      id: 5,
      title: "Compras del Periodo",
      value: monthlyStats.purchaseCount,
      icon: ShoppingCart,
      change: monthlyStats.purchaseCountChange,
      color: "text-blue-500",
      section: "financial" as const,
    },
    {
      id: 6,
      title: "Costo Promedio Por Compra",
      value: `$${monthlyStats.averagePurchaseCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
      icon: CreditCard,
      change: monthlyStats.averagePurchaseCostChange,
      color: "text-purple-500",
      section: "financial" as const,
    },
  ];

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Estadísticas"
    >
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <BarChart3 className="h-4 w-4 text-[#818CF8]" aria-hidden="true" />
          <h1 className="text-lg font-semibold tracking-tight text-slate-50">Estadísticas</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <DateRangeSelector
            onChange={setDateRange}
            value={dateRange}
            variant="dark"
            compact
            align="end"
            className="mb-0"
          />
          <Select value={pestanaActiva} onValueChange={setPestanaSeleccionada}>
            <SelectTrigger
              aria-label="Seleccionar módulo de estadísticas"
              className="ki-focus-ring h-9 w-[170px] rounded-lg border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-slate-200 hover:border-white/[0.14] hover:bg-white/[0.05] focus:ring-0 focus:ring-offset-0"
            >
              <SelectValue placeholder="Módulo" />
            </SelectTrigger>
            <SelectContent className="ki-portal rounded-xl border-white/10 bg-[#171C2A] text-slate-100">
              {pestanasHabilitadas.map((pestana) => (
                <SelectItem
                  key={pestana.valor}
                  value={pestana.valor}
                  className="focus:bg-white/[0.06] focus:text-slate-50"
                >
                  {pestana.etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      {cargandoModulos ? (
        <div
          className="space-y-4"
          aria-busy="true"
          aria-label="Cargando módulos activos"
        >
          <div className="h-10 w-full max-w-sm animate-pulse rounded-lg bg-white/[0.04] motion-reduce:animate-none" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl bg-white/[0.04] motion-reduce:animate-none"
              />
            ))}
          </div>
        </div>
      ) : pestanasHabilitadas.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-8 text-center">
          <BarChart3 className="mx-auto mb-4 h-8 w-8 text-slate-500" />
          <p className="text-sm font-medium text-slate-200">No hay estadísticas para mostrar</p>
          <p className="mt-1 text-xs text-slate-400">
            Todos los módulos con estadísticas están deshabilitados. Activa alguno en Configuración
            → Módulos para ver sus indicadores aquí.
          </p>
        </div>
      ) : (
        <Tabs
          value={pestanaActiva}
          onValueChange={setPestanaSeleccionada}
          className="space-y-4"
        >
          {/* Pestaña Compras */}
          {mostrarCompras && (
            <TabsContent value="compras" className="space-y-8">
              {/* KPIs principales */}
              <StatCards stats={purchaseStats} />

              {/* Sección: Distribución de Inversión */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-1 rounded-full bg-primary" />
                  <h3 className="type-section-title">Distribución de Inversión</h3>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <MonthlyPurchasesByBUCard
                    monthlyPurchasesByBU={monthlyPurchasesByBU}
                    className="col-span-1"
                  />
                  <PurchasesBySupplierCard purchasesBySupplier={purchasesBySupplier} />
                </div>
              </div>

              {/* Sección: Análisis por Categoría */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-1 rounded-full bg-accent" />
                  <h3 className="type-section-title">Análisis por Categoría</h3>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <MonthlySpendingByAssetTypeCard
                    monthlySpendingByAssetType={monthlySpendingByAssetType}
                  />
                  <PurchaseFrequencyByBUCard purchaseFrequencyByBU={purchaseFrequencyByBU} />
                </div>
              </div>

              {/* Sección: Tendencias */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-1 rounded-full bg-chart-2" />
                  <h3 className="type-section-title">Tendencias Mensuales</h3>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <MonthlyPurchaseTrendCard monthlyPurchaseTrend={monthlyPurchaseTrend} />
                  <MonthlyInvestmentTrendCard monthlyInvestmentTrend={monthlyInvestmentTrend} />
                </div>
              </div>

              {/* Sección: Análisis Comparativo */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-1 rounded-full bg-chart-4" />
                  <h3 className="type-section-title">Análisis Comparativo</h3>
                </div>
                <AvgCostPerPurchaseByBUCard avgCostData={avgCostPerPurchaseByBU} />
              </div>

              {/* Sección: Proyección */}
              <div className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-1 rounded-full bg-chart-1" />
                  <h3 className="type-section-title">Proyección y Predicción</h3>
                </div>
                <PurchaseForecastCard data={purchaseForecast} />
              </div>

              {/* El treemap llega vía las analíticas de Help Desk: sin ese módulo no hay dato. */}
              {mostrarHelpdesk &&
                helpdeskAnalytics?.investmentTreemap &&
                helpdeskAnalytics.investmentTreemap.length > 0 && (
                  <InvestmentTreemapCard data={helpdeskAnalytics.investmentTreemap} />
                )}
            </TabsContent>
          )}

          {/* Pestaña Inventario */}
          {mostrarInventario && (
            <TabsContent value="inventario" className="space-y-6">
              <StatCards stats={generalStats} />

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                <EquipmentByTypeCard
                  equipmentByType={equipmentByType}
                  totalAssets={assetStats.total}
                />
                <EquipmentByBusinessCard equipmentByBusiness={equipmentByBusiness} />
                <EquipmentHierarchyCard
                  data={equipmentByBusiness.map((item) => ({ name: item.name, count: item.value }))}
                />
              </div>

              {/* Su fuente es Compras (ver `fetchAssetTypesByBU`): sin ese módulo no se muestra. */}
              {mostrarCompras && <AssetTypesByBUCard assetTypesData={assetTypesByBU} />}

              <RecentAssetsTable recentAssets={recentAssets} />
            </TabsContent>
          )}

          {/* Pestaña Tóners */}
          {mostrarToner && (
            <TabsContent value="toners" className="space-y-8">
              {/* Info banner */}
              <div className="flex items-center gap-3 p-4 rounded-xl bg-primary/5 border border-primary/10">
                <div className="p-2 rounded-lg bg-primary/10">
                  <BarChart3 className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium">Análisis Histórico de Tóners</p>
                  <p className="type-meta">
                    Esta sección muestra todos los datos históricos desde el inicio, sin aplicar el
                    filtro de fechas.
                  </p>
                </div>
              </div>

              {isTonerAnalyticsLoading ? (
                <div
                  className="space-y-4"
                  aria-busy="true"
                  aria-label="Cargando análisis de tóner"
                >
                  <div className="h-8 w-56 animate-pulse rounded-md bg-white/[0.05] motion-reduce:animate-none" />
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className="h-32 animate-pulse rounded-2xl bg-white/[0.04] motion-reduce:animate-none"
                      />
                    ))}
                  </div>
                </div>
              ) : tonerAnalytics ? (
                <div className="space-y-8">
                  {/* IGE - Índice Global de Eficiencia */}
                  <TonerEfficiencyIndex index={tonerAnalytics.globalEfficiencyIndex} />

                  {/* Sección 1: Resumen General */}
                  <TonerGeneralSummary
                    avgCostPerPrint={tonerAnalytics.avgCostPerPrint}
                    monthlyCostTrend={tonerAnalytics.monthlyCostTrend}
                    totalTonersUsed={tonerAnalytics.totalTonersUsed}
                    avgPrintsPerToner={tonerAnalytics.avgPrintsPerToner}
                    costPerPrintByUnit={tonerAnalytics.costPerPrintByUnit}
                  />

                  {/* Sección 2: Unidades de Negocio */}
                  <TonerBusinessUnits
                    tonersConsumedByUnit={tonerAnalytics.tonersConsumedByUnit}
                    efficiencyRanking={tonerAnalytics.efficiencyRanking}
                  />

                  {/* Sección 3: Mantenimiento y Operación */}
                  <TonerMaintenance
                    avgDaysPerToner={tonerAnalytics.avgDaysPerToner}
                    avgDaysPerTonerByUnit={tonerAnalytics.avgDaysPerTonerByUnit}
                    avgPrintsByUnit={tonerAnalytics.efficiencyRanking.map((r) => ({
                      unit: r.unit,
                      avgPrints: r.avgPrints,
                    }))}
                    tonersChangesByUnit={tonerAnalytics.tonersChangesByUnit}
                    avgReplacementTime={tonerAnalytics.avgReplacementTime}
                    failureRate={tonerAnalytics.failureRate}
                    theoreticalVsActualYield={tonerAnalytics.theoreticalVsActualYield}
                  />

                  {/* Sección 4: Eficiencia Financiera */}
                  <TonerFinancialEfficiency
                    costPerPrintByUnit={tonerAnalytics.costPerPrintByUnit}
                    yieldVariation={tonerAnalytics.yieldVariation}
                    estimatedSavings={tonerAnalytics.estimatedSavings}
                    tonerBudgetPercentage={tonerAnalytics.tonerBudgetPercentage}
                  />

                  {/* Tabla de Últimos Tóners */}
                  <RecentTonersTable recentToners={recentToners.slice(0, 5)} />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Printer className="h-12 w-12 text-muted-foreground/50 mb-4" />
                  <p className="font-medium">No hay datos disponibles</p>
                  <p className="type-meta">
                    Aún no se han registrado datos de tóner
                  </p>
                </div>
              )}
            </TabsContent>
          )}

          {/* Pestaña Help Desk */}
          {mostrarHelpdesk && (
            <TabsContent value="helpdesk" className="space-y-4">
              <Tabs
                value={pestanaHelpdesk}
                onValueChange={setPestanaHelpdesk}
                className="space-y-4"
              >
                <TabsList className="inline-flex h-auto w-full flex-wrap items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] p-1 text-slate-400 sm:w-auto">
                  {[
                    { value: "resumen", label: "Resumen y SLA" },
                    { value: "tendencias", label: "Tendencias y Horarios" },
                    { value: "equipo", label: "Equipo y Categorías" },
                    { value: "avanzado", label: "Análisis Avanzado" },
                  ].map((tab) => (
                    <TabsTrigger
                      key={tab.value}
                      value={tab.value}
                      className={cn(
                        "flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors focus-visible:ring-[#818CF8] focus-visible:ring-offset-0 sm:flex-none",
                        "data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-50 data-[state=active]:shadow-none",
                      )}
                    >
                      {tab.label}
                    </TabsTrigger>
                  ))}
                </TabsList>

                {helpdeskAnalytics ? (
                  <>
                    <TabsContent value="resumen" className="mt-0 space-y-4">
                      <div
                        className={`space-y-4 stagger-in ${isHelpdeskFetching ? "opacity-70 transition-opacity" : ""}`}
                      >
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
                          csatScore={csatStats?.csatScore}
                          csatTotalSurveys={csatStats?.totalSurveys}
                          csatAverageRating={csatStats?.averageRating}
                          surveyDetails={surveyDetails}
                          dateRange={formattedDateRange}
                          trends={{
                            slaResponseRate: helpdeskAnalytics.trends.slaResponseRate,
                            slaResolutionRate: helpdeskAnalytics.trends.slaResolutionRate,
                            reopenedTickets: helpdeskAnalytics.trends.reopenedTickets,
                          }}
                        />

                        <div className="grid items-start gap-3 lg:grid-cols-2">
                          <SLAGaugeCard
                            slaCompliance={
                              helpdeskAnalytics.slaCompliance || {
                                response: null,
                                resolution: null,
                              }
                            }
                            slaByPolicy={helpdeskAnalytics.slaByPolicy || []}
                            slaByClient={helpdeskAnalytics.slaByClient || []}
                            slaSinPoliza={helpdeskAnalytics.slaSinPoliza ?? 0}
                          />
                          <HelpdeskFunnelCard data={helpdeskAnalytics.funnelData || []} />
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="tendencias" className="mt-0 space-y-4">
                      <div
                        className={`space-y-4 stagger-in ${isHelpdeskFetching ? "opacity-70 transition-opacity" : ""}`}
                      >
                        <HelpdeskTrendCharts
                          ticketTrend={helpdeskAnalytics.ticketTrend}
                          ticketsByHour={helpdeskAnalytics.ticketsByHour}
                          ticketsByDay={helpdeskAnalytics.ticketsByDay}
                        />
                        <TicketHeatmapCard data={helpdeskAnalytics.ticketsByDayHour || []} />
                        <TicketStatusEvolutionCard data={helpdeskAnalytics.statusEvolution || []} />
                      </div>
                    </TabsContent>

                    <TabsContent value="equipo" className="mt-0 space-y-4">
                      <div
                        className={`space-y-4 stagger-in ${isHelpdeskFetching ? "opacity-70 transition-opacity" : ""}`}
                      >
                        <HelpdeskCategoryCharts
                          ticketsByCategory={helpdeskAnalytics.ticketsByCategory}
                          ticketsByPriority={helpdeskAnalytics.ticketsByPriority}
                          ticketsByStatus={helpdeskAnalytics.ticketsByStatus}
                        />
                        <HelpdeskAgentPerformance
                          ticketsByAgent={helpdeskAnalytics.ticketsByAgent}
                        />
                        <div className="grid gap-3 lg:grid-cols-2">
                          <RankingsCard
                            agentRankings={helpdeskAnalytics.agentRankings || []}
                            supplierRankings={
                              mostrarCompras ? helpdeskAnalytics.supplierRankings || [] : []
                            }
                            mostrarProveedores={mostrarCompras}
                            categoryRankings={helpdeskAnalytics.categoryRankings || []}
                          />
                          <UBComparisonRadarCard data={helpdeskAnalytics.ubMetrics || []} />
                        </div>
                        <SatisfactionLikertCard data={helpdeskAnalytics.likertData || []} />
                      </div>
                    </TabsContent>

                    <TabsContent value="avanzado" className="mt-0 space-y-4">
                      <div
                        className={`space-y-4 stagger-in ${isHelpdeskFetching ? "opacity-70 transition-opacity" : ""}`}
                      >
                        <div className="grid gap-3 lg:grid-cols-2">
                          <AnomalyDetectionCard
                            purchases={purchaseAnomalies}
                            tickets={ticketAnomalies}
                            mostrarCompras={mostrarCompras}
                          />
                          <KPICorrelationMatrixCard
                            kpis={helpdeskAnalytics.kpiValues || []}
                            correlations={helpdeskAnalytics.kpiCorrelations || []}
                          />
                        </div>
                        <TicketFlowSankeyCard
                          data={helpdeskAnalytics.categoryStatusFlow || []}
                        />
                        {/* La burbuja mezcla Compras + Help Desk + Inventario: solo con los tres activos. */}
                        {mostrarCompras && mostrarInventario && (
                          <CostVolumeUptimeBubbleCard data={helpdeskAnalytics.bubbleData || []} />
                        )}
                      </div>
                    </TabsContent>
                  </>
                ) : isHelpdeskLoading ? (
                  <HelpdeskSkeleton />
                ) : (
                  <div className="flex items-center justify-center py-12">
                    <div className="text-muted-foreground">No hay datos disponibles</div>
                  </div>
                )}
              </Tabs>
            </TabsContent>
          )}

          {/* Pestaña Mantenimiento */}
          {mostrarMantenimiento && (
            <TabsContent value="mantenimiento" className="space-y-6">
              {isMaintenanceLoading ? (
                <div
                  className="space-y-4"
                  aria-busy="true"
                  aria-label="Cargando estadísticas de mantenimiento"
                >
                  <div className="h-8 w-64 animate-pulse rounded-md bg-white/[0.05] motion-reduce:animate-none" />
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className="h-32 animate-pulse rounded-2xl bg-white/[0.04] motion-reduce:animate-none"
                      />
                    ))}
                  </div>
                </div>
              ) : maintenanceAnalytics ? (
                <div className={isMaintenanceFetching ? "opacity-70 transition-opacity" : ""}>
                  <MaintenanceOperationalKPIs
                    totalRecords={maintenanceAnalytics.operationalKPIs.totalRecords}
                    thisMonthRecords={maintenanceAnalytics.operationalKPIs.thisMonthRecords}
                    avgDuration={maintenanceAnalytics.operationalKPIs.avgDuration}
                    totalRecordsChange={maintenanceAnalytics.operationalKPIs.totalRecordsChange}
                    avgDurationChange={maintenanceAnalytics.operationalKPIs.avgDurationChange}
                    complianceRate={maintenanceAnalytics.operationalKPIs.complianceRate}
                    totalScheduled={maintenanceAnalytics.operationalKPIs.totalScheduled}
                    overdueCount={maintenanceAnalytics.operationalKPIs.overdueCount}
                    cancellationRate={maintenanceAnalytics.operationalKPIs.cancellationRate}
                  />

                  <MaintenanceQualityIndicators
                    healthIndex={maintenanceAnalytics.qualityIndicators.healthIndex}
                    totalItems={maintenanceAnalytics.qualityIndicators.totalItems}
                    completedItems={maintenanceAnalytics.qualityIndicators.completedItems}
                    itemsWithObs={maintenanceAnalytics.qualityIndicators.itemsWithObs}
                    itemsNA={maintenanceAnalytics.qualityIndicators.itemsNA}
                    avgLeadTime={maintenanceAnalytics.qualityIndicators.avgLeadTime}
                    avgLeadTimeChange={maintenanceAnalytics.qualityIndicators.avgLeadTimeChange}
                  />

                  <MaintenanceTrendCharts
                    monthlyTrend={maintenanceAnalytics.monthlyTrend}
                    scheduleComplianceTrend={maintenanceAnalytics.scheduleComplianceTrend}
                    qualityTrend={maintenanceAnalytics.qualityTrend}
                  />

                  <MaintenanceDistributionCharts
                    recordsByBusinessUnit={maintenanceAnalytics.recordsByBusinessUnit}
                    durationDistribution={maintenanceAnalytics.durationDistribution}
                    recordsByChecklist={maintenanceAnalytics.recordsByChecklist}
                  />

                  <MaintenanceQualityAnalysis
                    categorySuccessRate={maintenanceAnalytics.categorySuccessRate}
                    itemsWithMostObservations={maintenanceAnalytics.itemsWithMostObservations}
                    topNoAplicaItems={maintenanceAnalytics.topNoAplicaItems}
                  />

                  <MaintenancePerformanceCharts
                    recordsByTechnician={maintenanceAnalytics.recordsByTechnician}
                    topAssets={maintenanceAnalytics.topAssets}
                  />

                  <MaintenanceGanttCard tasks={maintenanceTasks} />
                </div>
              ) : (
                <div className="flex items-center justify-center py-16">
                  <div className="text-center">
                    <Wrench className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                    <p className="font-medium">No hay datos disponibles</p>
                    <p className="type-meta mt-1">
                      Aún no se han registrado mantenimientos
                    </p>
                  </div>
                </div>
              )}
            </TabsContent>
          )}

          {/* Pestaña Transferencias */}
          {mostrarInventario && (
            <TabsContent value="transferencias" className="space-y-6">
              <TransferReportsCard />
            </TabsContent>
          )}

          {/* Pestaña Endpoints — resumen; el detalle técnico vive en Gestión de Endpoints */}
          {mostrarEndpoints && (
            <TabsContent value="endpoints" className="space-y-6">
              <EndpointsSummaryTab />
            </TabsContent>
          )}
        </Tabs>
      )}
    </section>
  );
};

export default Statistics;

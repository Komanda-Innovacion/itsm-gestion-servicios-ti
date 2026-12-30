import { useState, useMemo, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, ArrowRight, Activity, Layers, TrendingUp, ArrowRightLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { DateRange } from "react-day-picker";
import { startOfMonth, endOfMonth, format } from "date-fns";

import StatCards from "@/components/dashboard/StatCards";
import DashboardHeader from "@/components/dashboard/DashboardHeader";
import { DashboardSkeleton } from "@/components/dashboard/DashboardSkeleton";
import EquipmentByTypeCard from "@/components/dashboard/EquipmentByTypeCard";
import EquipmentByBusinessCard from "@/components/dashboard/EquipmentByBusinessCard";
import RecentAssetsTable from "@/components/dashboard/RecentAssetsTable";
import MonthlyPurchaseTrendCard from "@/components/dashboard/MonthlyPurchaseTrendCard";
import TransferAlertsWidget from "@/components/dashboard/TransferAlertsWidget";
import RecentTransfersWidget from "@/components/dashboard/RecentTransfersWidget";
import EndpointsExecutiveWidget from "@/components/dashboard/EndpointsExecutiveWidget";
import { Button } from "@/components/ui/button";

import {
  fetchAssetStatsWithTrends,
  fetchRecentAssets,
  fetchEquipmentByType,
  fetchEquipmentByBusiness,
} from "@/services/assetService";

import { fetchMonthlyStatsWithTrends } from "@/services/purchaseStatsService";

import { fetchMonthlyPurchaseTrend } from "@/services/purchaseService";

import { transferStatsService } from "@/services/transferStatsService";
import { useModules } from "@/hooks/useModules";
import { useAuth } from "@/contexts/AuthContext";
import { pestanasEstadisticasHabilitadas } from "@/config/modules";
import { IntelligenceDashboardHome } from "@/components/intelligence-dashboard/IntelligenceDashboardHome";
import { OperationalDashboard } from "@/components/intelligence-dashboard/operational/OperationalDashboard";

const Dashboard: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const today = new Date();
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(today),
    to: endOfMonth(today),
  });

  // El panel solo muestra (y consulta) datos de los módulos habilitados en
  // Configuración → Módulos. Mientras esa configuración carga no se muestra
  // ni se consulta nada (nada de destellos de módulos apagados); si la
  // lectura falla, `estaHabilitado` es fail-open y todo se considera activo.
  const { mapa, cargando: cargandoModulos, estaHabilitado } = useModules();
  const { canViewIntelligence } = useAuth();
  const modulosListos = !cargandoModulos;
  const mostrarInventario = modulosListos && estaHabilitado("inventario");
  const mostrarCompras = modulosListos && estaHabilitado("compras");
  const mostrarEndpoints = modulosListos && estaHabilitado("endpoints");
  const mostrarInteligencia =
    modulosListos && canViewIntelligence && estaHabilitado("helpdesk");
  const categoriasEstadisticas = pestanasEstadisticasHabilitadas(mapa);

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

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await queryClient.invalidateQueries();
    setTimeout(() => setIsRefreshing(false), 1000);
  }, [queryClient]);

  const {
    data: assetStats = {
      total: 0,
      active: 0,
      inactive: 0,
      totalChange: null,
      activeChange: null,
      inactiveChange: null,
    },
    isLoading: isAssetStatsLoading,
  } = useQuery({
    queryKey: ["assetStatsWithTrends", formattedDateRange],
    queryFn: () => fetchAssetStatsWithTrends(formattedDateRange),
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: true,
    retry: 3,
  });

  const { data: recentAssets = [], isLoading: isRecentAssetsLoading } = useQuery({
    queryKey: ["recentAssets", formattedDateRange],
    queryFn: () => fetchRecentAssets(formattedDateRange),
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: true,
    retry: 3,
  });

  const { data: equipmentByType = [], isLoading: isEquipmentByTypeLoading } = useQuery({
    queryKey: ["equipmentByType"],
    queryFn: fetchEquipmentByType,
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    retry: 3,
  });

  const { data: equipmentByBusiness = [], isLoading: isEquipmentByBusinessLoading } = useQuery({
    queryKey: ["equipmentByBusiness"],
    queryFn: fetchEquipmentByBusiness,
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    retry: 3,
  });

  const {
    data: monthlyStats = {
      totalInvestment: 0,
      purchaseCount: 0,
      averagePurchaseCost: 0,
      totalInvestmentChange: null,
      purchaseCountChange: null,
      averagePurchaseCostChange: null,
    },
    isLoading: isMonthlyStatsLoading,
  } = useQuery({
    queryKey: ["monthlyStatsWithTrends", formattedDateRange],
    queryFn: () => fetchMonthlyStatsWithTrends(formattedDateRange),
    enabled: mostrarCompras,
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: true,
    retry: 3,
  });

  const { data: monthlyPurchaseTrend = [], isLoading: isMonthlyPurchaseTrendLoading } = useQuery({
    queryKey: ["monthlyPurchaseTrend", formattedDateRange],
    queryFn: () => fetchMonthlyPurchaseTrend(formattedDateRange),
    enabled: mostrarCompras,
    refetchOnWindowFocus: false,
    staleTime: 1000 * 60 * 10,
    retry: 3,
  });

  const {
    data: transferMonthlyStats = {
      total: 0,
      change: null,
      by_urgency: { NORMAL: 0, ALTA: 0, CRITICA: 0 },
    },
    isLoading: isTransferStatsLoading,
  } = useQuery({
    queryKey: ["transferMonthlyStats", formattedDateRange],
    queryFn: () => transferStatsService.fetchMonthlyStats(formattedDateRange),
    // Las transferencias son parte de Inventario (ver `prefijos` en modules.ts).
    enabled: mostrarInventario,
    staleTime: 1000 * 60 * 2,
    refetchOnWindowFocus: true,
    retry: 3,
  });

  const isInitialLoading =
    cargandoModulos || (isAssetStatsLoading && isMonthlyStatsLoading && isTransferStatsLoading);

  const hayDatosDelPanel = mostrarInventario || mostrarCompras || mostrarEndpoints;

  const stats = [
    ...(mostrarInventario
      ? [
          {
            id: 1,
            title: "Total de Equipos",
            value: assetStats.total,
            icon: Layers,
            change: assetStats.totalChange,
            color: "text-signal",
            section: "equipment" as const,
          },
          {
            id: 2,
            title: "Equipos Activos",
            value: assetStats.active,
            icon: Activity,
            change: assetStats.activeChange,
            color: "text-emerald-500",
            section: "equipment" as const,
          },
          {
            id: 3,
            title: "Equipos Inactivos",
            value: assetStats.inactive,
            icon: BarChart3,
            change: assetStats.inactiveChange,
            color: "text-muted-foreground",
            section: "equipment" as const,
          },
          {
            id: 7,
            title: "Transferencias del Periodo",
            value: transferMonthlyStats.total,
            icon: ArrowRightLeft,
            change: transferMonthlyStats.change,
            color: "text-sky-500",
            section: "transfer" as const,
          },
        ]
      : []),
    ...(mostrarCompras
      ? [
          {
            id: 4,
            title: "Inversión en el Periodo",
            value: `$${monthlyStats.totalInvestment.toLocaleString()}`,
            icon: TrendingUp,
            change: monthlyStats.totalInvestmentChange,
            color: "text-emerald-500",
            section: "financial" as const,
          },
          {
            id: 5,
            title: "Compras del Periodo",
            value: monthlyStats.purchaseCount,
            icon: Layers,
            change: monthlyStats.purchaseCountChange,
            color: "text-signal",
            section: "financial" as const,
          },
          {
            id: 6,
            title: "Costo Promedio Por Compra",
            value: `$${monthlyStats.averagePurchaseCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
            icon: TrendingUp,
            change: monthlyStats.averagePurchaseCostChange,
            color: "text-violet-500",
            section: "financial" as const,
          },
        ]
      : []),
  ];

  if (isInitialLoading) {
    return <DashboardSkeleton />;
  }

  const contenidoLegado = (
    <>
      <StatCards stats={stats} />

      {!hayDatosDelPanel && (
        <div className="instrument-panel p-8 text-center">
          <p className="font-medium">No hay datos para mostrar</p>
          <p className="type-meta mt-1">
            Los módulos de este panel (Inventario, Compras y Endpoints) están deshabilitados. Activa
            alguno en Configuración → Módulos para ver sus indicadores aquí.
          </p>
        </div>
      )}

      {mostrarInventario && (
        <div className="grid gap-4 md:grid-cols-2">
          <div
            className="animate-fade-slide-up"
            style={{ animationDelay: "200ms", animationFillMode: "both" }}
          >
            {isEquipmentByTypeLoading ? (
              <div className="instrument-panel h-[260px] sm:h-[320px] animate-pulse" />
            ) : (
              <EquipmentByTypeCard
                equipmentByType={equipmentByType}
                totalAssets={assetStats.total}
              />
            )}
          </div>

          <div
            className="animate-fade-slide-up"
            style={{ animationDelay: "250ms", animationFillMode: "both" }}
          >
            {isEquipmentByBusinessLoading ? (
              <div className="instrument-panel h-[260px] sm:h-[320px] animate-pulse" />
            ) : (
              <EquipmentByBusinessCard equipmentByBusiness={equipmentByBusiness} />
            )}
          </div>
        </div>
      )}

      {mostrarCompras && (
        <div
          className="animate-fade-slide-up"
          style={{ animationDelay: "300ms", animationFillMode: "both" }}
        >
          {isMonthlyPurchaseTrendLoading ? (
            <div className="instrument-panel h-[300px] sm:h-[400px] animate-pulse" />
          ) : (
            <MonthlyPurchaseTrendCard monthlyPurchaseTrend={monthlyPurchaseTrend} />
          )}
        </div>
      )}

      {mostrarInventario && (
        <div
          className="animate-fade-slide-up"
          style={{ animationDelay: "200ms", animationFillMode: "both" }}
        >
          <TransferAlertsWidget />
        </div>
      )}

      {mostrarEndpoints && (
        <div
          className="animate-fade-slide-up"
          style={{ animationDelay: "225ms", animationFillMode: "both" }}
        >
          <EndpointsExecutiveWidget />
        </div>
      )}

      {mostrarInventario && (
        <div
          className="animate-fade-slide-up"
          style={{ animationDelay: "250ms", animationFillMode: "both" }}
        >
          {isRecentAssetsLoading ? (
            <div className="instrument-panel h-[240px] sm:h-[300px] animate-pulse" />
          ) : (
            <RecentAssetsTable recentAssets={recentAssets} />
          )}
        </div>
      )}

      {mostrarInventario && (
        <div
          className="animate-fade-slide-up"
          style={{ animationDelay: "300ms", animationFillMode: "both" }}
        >
          <RecentTransfersWidget />
        </div>
      )}

      {categoriasEstadisticas.length > 0 && (
        <div
          className="animate-fade-slide-up"
          style={{ animationDelay: "350ms", animationFillMode: "both" }}
        >
          <div className="instrument-panel overflow-hidden">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5">
              <div className="flex items-start gap-4">
                <div className="p-2.5 rounded-xl bg-signal/10 shrink-0">
                  <BarChart3 className="h-5 w-5 text-signal" />
                </div>
                <div>
                  <h3 className="type-section-title">Análisis detallado</h3>
                  <p className="type-meta mt-1">
                    Explora KPIs por categoría:{" "}
                    {categoriasEstadisticas
                      .map((categoria) => categoria.etiqueta.toLowerCase())
                      .join(", ")}
                  </p>
                </div>
              </div>
              <Button
                onClick={() => navigate("/estadisticas")}
                className="shrink-0 gap-2 bg-signal text-white hover:bg-signal/90"
                size="sm"
              >
                Ver análisis completo
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="space-y-6">
      {mostrarInteligencia ? (
        <IntelligenceDashboardHome>
          {hayDatosDelPanel ? (
            <OperationalDashboard
              mostrarInventario={mostrarInventario}
              mostrarCompras={mostrarCompras}
              mostrarEndpoints={mostrarEndpoints}
              assetStats={assetStats}
              equipmentByType={equipmentByType}
              equipmentByBusiness={equipmentByBusiness}
              isLoadingEquipmentByType={isEquipmentByTypeLoading}
              isLoadingEquipmentByBusiness={isEquipmentByBusinessLoading}
              recentAssets={recentAssets}
              isLoadingRecentAssets={isRecentAssetsLoading}
              monthlyStats={monthlyStats}
              monthlyPurchaseTrend={monthlyPurchaseTrend}
              isLoadingMonthlyStats={isMonthlyStatsLoading}
              isLoadingPurchaseTrend={isMonthlyPurchaseTrendLoading}
              transferMonthlyStats={transferMonthlyStats}
              isLoadingTransferStats={isTransferStatsLoading}
              dateRange={dateRange}
              onDateChange={setDateRange}
              categoriasEstadisticas={categoriasEstadisticas}
              onNavigateStatistics={() => navigate("/estadisticas")}
            />
          ) : null}
        </IntelligenceDashboardHome>
      ) : (
        <>
          <DashboardHeader
            onDateChange={setDateRange}
            onRefresh={handleRefresh}
            isRefreshing={isRefreshing}
          />
          {contenidoLegado}
        </>
      )}
    </div>
  );
};

export default Dashboard;

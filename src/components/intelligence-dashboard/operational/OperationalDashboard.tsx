import type { ReactNode } from "react";
import type { DateRange } from "react-day-picker";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "../InfoTooltip";
import { KpiCard } from "../KpiCard";
import { formatearEntero, formatearMoneda } from "../intelligenceFormat";
import { OperationalDateSelector } from "./OperationalDateSelector";
import { OperationalDelta } from "./OperationalDelta";
import {
  AnalysisCTA,
  EquipmentTypeCard,
  EquipmentUnitCard,
  PurchaseTrendCard,
  type EquipmentTypeItem,
  type EquipmentUnitItem,
  type MonthlyPurchasePoint,
} from "./OperationalCards";
import { TransferAlertsBanner } from "./TransferAlertsBanner";
import { RecentTransfersCard } from "./RecentTransfersCard";
import { EndpointsModuleCard } from "./EndpointsModuleCard";
import { RecentAssetsCard, type RecentAssetRow } from "./RecentAssetsCard";

export interface OperationalAssetStats {
  total: number;
  active: number;
  inactive: number;
  totalChange: number | null;
  activeChange: number | null;
  inactiveChange: number | null;
}

export interface OperationalMonthlyStats {
  totalInvestment: number;
  purchaseCount: number;
  averagePurchaseCost: number;
  totalInvestmentChange: number | null;
  purchaseCountChange: number | null;
  averagePurchaseCostChange: number | null;
}

export interface OperationalTransferStats {
  total: number;
  change: number | null;
  by_urgency: { NORMAL: number; ALTA: number; CRITICA: number };
}

interface OperationalDashboardProps {
  mostrarInventario: boolean;
  mostrarCompras: boolean;
  mostrarEndpoints: boolean;
  assetStats: OperationalAssetStats;
  equipmentByType: EquipmentTypeItem[];
  equipmentByBusiness: EquipmentUnitItem[];
  isLoadingEquipmentByType: boolean;
  isLoadingEquipmentByBusiness: boolean;
  recentAssets: RecentAssetRow[];
  isLoadingRecentAssets: boolean;
  monthlyStats: OperationalMonthlyStats;
  monthlyPurchaseTrend: MonthlyPurchasePoint[];
  isLoadingMonthlyStats: boolean;
  isLoadingPurchaseTrend: boolean;
  transferMonthlyStats: OperationalTransferStats;
  isLoadingTransferStats: boolean;
  dateRange: DateRange | undefined;
  onDateChange: (range: DateRange | undefined) => void;
  categoriasEstadisticas: Array<{ etiqueta: string }>;
  onNavigateStatistics: () => void;
}

function TooltipModulo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <>
      <p className="font-medium text-slate-100">{titulo}</p>
      {children}
      <p className="text-slate-400">
        Usa el rango de fechas de operación; no aplica los filtros de experiencia.
      </p>
    </>
  );
}

/**
 * Bloque operativo del dashboard: inventario, compras, transferencias y endpoints.
 * Reutiliza las mismas consultas y datos del panel anterior, con la superficie visual
 * oscura de Komanda Intelligence.
 */
export function OperationalDashboard({
  mostrarInventario,
  mostrarCompras,
  mostrarEndpoints,
  assetStats,
  equipmentByType,
  equipmentByBusiness,
  isLoadingEquipmentByType,
  isLoadingEquipmentByBusiness,
  recentAssets,
  isLoadingRecentAssets,
  monthlyStats,
  monthlyPurchaseTrend,
  isLoadingMonthlyStats,
  isLoadingPurchaseTrend,
  transferMonthlyStats,
  isLoadingTransferStats,
  dateRange,
  onDateChange,
  categoriasEstadisticas,
  onNavigateStatistics,
}: OperationalDashboardProps) {
  const hayResumen = mostrarInventario || mostrarCompras;
  const hayFilaCompras = mostrarCompras || mostrarInventario;
  const hayDosColumnasCompras = mostrarCompras && mostrarInventario;

  return (
    <section className="space-y-4 border-t border-white/[0.06] pt-6" aria-label="Operación y activos">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="text-base font-semibold tracking-tight text-slate-50">Operación y activos</h2>
          <InfoTooltip label="Explicar operación y activos">
            <p className="font-medium text-slate-100">Operación y activos</p>
            <p>
              Indicadores de inventario, compras, transferencias y endpoints para el rango de
              fechas seleccionado.
            </p>
            <p>
              Este bloque no usa los filtros de experiencia (cliente, sucursal, agente, canal,
              sentimiento o riesgo).
            </p>
          </InfoTooltip>
        </div>
        <OperationalDateSelector dateRange={dateRange} onChange={onDateChange} />
      </div>

      {(hayResumen || mostrarEndpoints) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {mostrarInventario && (
            <KpiCard
              label="Inventario"
              value={formatearEntero(assetStats.total)}
              suffix="equipos"
              delta={<OperationalDelta change={assetStats.totalChange} />}
              subline={`${formatearEntero(assetStats.active)} activos · ${formatearEntero(assetStats.inactive)} inactivos`}
              tooltipLabel="Explicar inventario"
              tooltip={
                <TooltipModulo titulo="Inventario">
                  <p>
                    Total de equipos registrados, con el desglose de activos e inactivos. La
                    variación compara contra el periodo anterior.
                  </p>
                </TooltipModulo>
              }
            />
          )}

          {mostrarCompras && (
            <KpiCard
              label="Compras del periodo"
              value={formatearMoneda(monthlyStats.totalInvestment)}
              delta={<OperationalDelta change={monthlyStats.totalInvestmentChange} />}
              subline={`${formatearEntero(monthlyStats.purchaseCount)} compras · prom. ${formatearMoneda(monthlyStats.averagePurchaseCost)}`}
              tooltipLabel="Explicar compras del periodo"
              tooltip={
                <TooltipModulo titulo="Compras del periodo">
                  <p>
                    Inversión total, número de compras y costo promedio por compra en el rango
                    seleccionado.
                  </p>
                  <p>
                    Costo promedio exacto: {formatearMoneda(monthlyStats.averagePurchaseCost, 2)}.
                  </p>
                </TooltipModulo>
              }
              isLoading={isLoadingMonthlyStats}
            />
          )}

          {mostrarInventario && (
            <KpiCard
              label="Transferencias"
              value={formatearEntero(transferMonthlyStats.total)}
              delta={<OperationalDelta change={transferMonthlyStats.change} />}
              subline={`${formatearEntero(transferMonthlyStats.by_urgency.CRITICA)} críticas · ${formatearEntero(transferMonthlyStats.by_urgency.ALTA)} altas`}
              tooltipLabel="Explicar transferencias"
              tooltip={
                <TooltipModulo titulo="Transferencias del periodo">
                  <p>Movimientos de activos solicitados en el rango seleccionado.</p>
                  <p>
                    Urgencia: {formatearEntero(transferMonthlyStats.by_urgency.NORMAL)} normales ·{" "}
                    {formatearEntero(transferMonthlyStats.by_urgency.ALTA)} altas ·{" "}
                    {formatearEntero(transferMonthlyStats.by_urgency.CRITICA)} críticas.
                  </p>
                </TooltipModulo>
              }
              isLoading={isLoadingTransferStats}
            />
          )}

          {mostrarEndpoints && <EndpointsModuleCard />}
        </div>
      )}

      {mostrarInventario && <TransferAlertsBanner />}

      {mostrarInventario && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <EquipmentTypeCard
            items={equipmentByType}
            totalAssets={assetStats.total}
            isLoading={isLoadingEquipmentByType}
            className="lg:col-span-5"
          />
          <EquipmentUnitCard
            items={equipmentByBusiness}
            isLoading={isLoadingEquipmentByBusiness}
            className="lg:col-span-7"
          />
        </div>
      )}

      {hayFilaCompras && (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            hayDosColumnasCompras && "lg:grid-cols-12",
          )}
        >
          {mostrarCompras && (
            <PurchaseTrendCard
              data={monthlyPurchaseTrend}
              isLoading={isLoadingPurchaseTrend}
              className={cn(hayDosColumnasCompras && "lg:col-span-7")}
            />
          )}
          {mostrarInventario && (
            <RecentTransfersCard
              className={cn(hayDosColumnasCompras && "lg:col-span-5")}
            />
          )}
        </div>
      )}

      {mostrarInventario && (
        <RecentAssetsCard assets={recentAssets} isLoading={isLoadingRecentAssets} />
      )}

      {categoriasEstadisticas.length > 0 && (
        <AnalysisCTA
          categorias={categoriasEstadisticas}
          onNavigate={onNavigateStatistics}
        />
      )}
    </section>
  );
}

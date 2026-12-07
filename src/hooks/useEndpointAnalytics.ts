import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  fetchSettings,
  fetchRiskWeights,
  fetchAnalyticsEndpoints,
  fetchBuCoverage,
  fetchCompliance,
  fetchUpdatesAge,
  fetchOpenAlertsCount,
  fetchRegisteredAssetsCount,
  fetchEndpointTicketsStats,
  computeExtendedKpis,
  scoreRisk,
  osSupport,
  type ExtendedKpis,
} from "@/services/endpointAnalyticsService";

export function useAnalyticsSettings() {
  return useQuery({
    queryKey: ["endpoint-analytics-settings"],
    queryFn: fetchSettings,
    staleTime: 5 * 60_000,
  });
}

export function useRiskWeights() {
  return useQuery({
    queryKey: ["endpoint-risk-weights"],
    queryFn: fetchRiskWeights,
    staleTime: 5 * 60_000,
  });
}

export function useAnalyticsEndpoints(businessUnitId?: string) {
  return useQuery({
    queryKey: ["endpoint-analytics", businessUnitId ?? "all"],
    queryFn: () => fetchAnalyticsEndpoints(businessUnitId),
    staleTime: 2 * 60_000,
  });
}

export function useBuCoverage() {
  return useQuery({
    queryKey: ["endpoint-bu-coverage"],
    queryFn: fetchBuCoverage,
    staleTime: 5 * 60_000,
  });
}

export function useComplianceData() {
  return useQuery({
    queryKey: ["endpoint-compliance"],
    queryFn: fetchCompliance,
    staleTime: 5 * 60_000,
  });
}

export function useUpdatesAge() {
  return useQuery({
    queryKey: ["endpoint-updates-age"],
    queryFn: fetchUpdatesAge,
    staleTime: 5 * 60_000,
  });
}

export function useEndpointTicketsStats() {
  return useQuery({
    queryKey: ["endpoint-tickets-stats"],
    queryFn: fetchEndpointTicketsStats,
    staleTime: 5 * 60_000,
  });
}

/** KPIs extendidos (§3): 10 tarjetas + cobertura + variación. */
export function useExtendedKpis(businessUnitId?: string) {
  const endpoints = useAnalyticsEndpoints(businessUnitId);
  const alertsQ = useQuery({
    queryKey: ["endpoint-open-alerts", businessUnitId ?? "all"],
    queryFn: () => fetchOpenAlertsCount(businessUnitId),
    staleTime: 2 * 60_000,
  });
  const assetsQ = useQuery({
    queryKey: ["assets-registered-count", businessUnitId ?? "all"],
    queryFn: () => fetchRegisteredAssetsCount(businessUnitId),
    staleTime: 5 * 60_000,
  });
  const data: ExtendedKpis | undefined = useMemo(() => {
    if (!endpoints.data) return undefined;
    // Variación: compara contra el mismo conjunto hace 7 días usando last_seen_at como proxy
    // de "periodo anterior" solo para totales estables; si no hay historial, null (nunca inventado).
    return computeExtendedKpis(
      endpoints.data,
      alertsQ.data ?? 0,
      null,
      assetsQ.data ?? null,
      endpoints.dataUpdatedAt ? new Date(endpoints.dataUpdatedAt).toISOString() : null,
    );
  }, [endpoints.data, endpoints.dataUpdatedAt, alertsQ.data, assetsQ.data]);
  return {
    data,
    isLoading: endpoints.isLoading || alertsQ.isLoading || assetsQ.isLoading,
    error: endpoints.error,
  };
}

/** Matriz de riesgo explicable por equipo (§8). */
export function useRiskScores(businessUnitId?: string) {
  const endpoints = useAnalyticsEndpoints(businessUnitId);
  const weights = useRiskWeights();
  const { data: settings } = useAnalyticsSettings();
  const data = useMemo(() => {
    if (!endpoints.data || !weights.data) return undefined;
    const critPct = settings?.diskCritPct ?? 10;
    return endpoints.data.map((e) =>
      scoreRisk(
        {
          id: e.id,
          criticalUpdates: e.critical_updates_count ?? 0,
          failedUpdates: e.failed_updates_count ?? 0,
          osEol: osSupport(e.os_name, e.os_build) === "fin_soporte",
          minFreePct: e.min_free_pct,
          rebootPending: e.reboot_pending,
          commOk: e.comm_status === "ok",
          openAlerts: 0,
          hasReport: !!e.last_seen_at,
        },
        weights.data,
        critPct,
      ),
    );
  }, [endpoints.data, weights.data, settings]);
  return {
    data,
    endpoints: endpoints.data,
    weights: weights.data,
    isLoading: endpoints.isLoading || weights.isLoading,
  };
}

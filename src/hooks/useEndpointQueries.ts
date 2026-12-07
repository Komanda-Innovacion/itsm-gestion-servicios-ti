import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { endpointService, type EndpointFilters } from "@/services/endpointService";

export function useEndpoints(filters: EndpointFilters) {
  return useQuery({
    queryKey: ["endpoints", filters],
    queryFn: () => endpointService.fetchEndpoints(filters),
    staleTime: 60_000,
  });
}

export function useEndpointKpis(businessUnitId?: string) {
  return useQuery({
    queryKey: ["endpoints-kpis", businessUnitId ?? "all"],
    queryFn: () => endpointService.fetchKpis(businessUnitId),
    staleTime: 60_000,
  });
}

export function useEndpointDetail(id: string) {
  const detail = useQuery({
    queryKey: ["endpoint", id],
    queryFn: () => endpointService.fetchById(id),
  });
  const drives = useQuery({
    queryKey: ["endpoint-drives", id],
    queryFn: () => endpointService.fetchDrives(id),
  });
  const updates = useQuery({
    queryKey: ["endpoint-updates", id],
    queryFn: () => endpointService.fetchUpdates(id),
  });
  const alerts = useQuery({
    queryKey: ["endpoint-alerts", id],
    queryFn: () => endpointService.fetchAlerts(id),
  });
  const measurements = useQuery({
    queryKey: ["endpoint-meas", id],
    queryFn: () => endpointService.fetchMeasurements(id),
  });
  const tickets = useQuery({
    queryKey: ["endpoint-tickets", id],
    queryFn: () => endpointService.fetchTickets(id),
  });
  return { detail, drives, updates, alerts, measurements, tickets };
}

export function useEndpointRules() {
  return useQuery({ queryKey: ["endpoint-rules"], queryFn: () => endpointService.fetchRules() });
}

export function useUpdateEndpointRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) =>
      endpointService.updateRule(id, patch as never),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["endpoint-rules"] }),
  });
}

export function useRuleExecutions() {
  return useQuery({
    queryKey: ["endpoint-executions"],
    queryFn: () => endpointService.fetchExecutions(),
  });
}

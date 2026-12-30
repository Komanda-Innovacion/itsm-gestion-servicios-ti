import { useQuery } from "@tanstack/react-query";
import { customerExperienceService } from "@/services/customerExperienceService";
import type { CustomerExperienceFilterState } from "@/types/customerExperience";

function claveFiltros(filters: CustomerExperienceFilterState) {
  return [
    filters.periodDays,
    filters.clientId,
    filters.branchId,
    filters.channel,
    filters.sentiment,
    filters.risk,
    filters.agentId,
  ] as const;
}

export function useCustomerExperienceOverview(
  filters: CustomerExperienceFilterState,
  enabled = true,
) {
  return useQuery({
    queryKey: ["customer-experience", "overview", ...claveFiltros(filters)],
    queryFn: () => customerExperienceService.fetchOverview(filters),
    enabled,
    staleTime: 60_000,
    retry: 2,
  });
}

export function useCustomerExperienceTrends(
  filters: CustomerExperienceFilterState,
  enabled = true,
) {
  return useQuery({
    queryKey: ["customer-experience", "trends", ...claveFiltros(filters)],
    queryFn: () => customerExperienceService.fetchTrends(filters),
    enabled,
    staleTime: 60_000,
    retry: 2,
  });
}

export function useCustomerExperienceRiskTickets(
  filters: CustomerExperienceFilterState,
  enabled = true,
  limit = 50,
) {
  return useQuery({
    queryKey: ["customer-experience", "risk-tickets", ...claveFiltros(filters), limit],
    queryFn: () => customerExperienceService.fetchRiskTickets(filters, limit),
    enabled,
    staleTime: 60_000,
    retry: 2,
  });
}

export function useCustomerExperienceFilterOptions(enabled = true) {
  return useQuery({
    queryKey: ["customer-experience", "filter-options"],
    queryFn: () => customerExperienceService.fetchFilterOptions(),
    enabled,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

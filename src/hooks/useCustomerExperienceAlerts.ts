import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customerExperienceService } from "@/services/customerExperienceService";
import type {
  CustomerExperienceAlert,
  CustomerExperienceFilterState,
} from "@/types/customerExperience";

export function useCustomerExperienceAlerts(
  filters: CustomerExperienceFilterState,
  enabled = true,
) {
  return useQuery({
    queryKey: [
      "customer-experience",
      "alerts",
      filters.periodDays,
      filters.clientId,
      filters.branchId,
      filters.channel,
      filters.sentiment,
      filters.risk,
      filters.agentId,
    ],
    queryFn: () => customerExperienceService.fetchAlerts(filters),
    enabled,
    staleTime: 30_000,
    retry: 2,
  });
}

export function useUpdateCustomerExperienceAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      alertId,
      status,
    }: {
      alertId: string;
      status: CustomerExperienceAlert["status"];
    }) => customerExperienceService.updateAlertStatus(alertId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["customer-experience"] });
    },
  });
}

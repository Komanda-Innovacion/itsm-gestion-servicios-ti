import { useQuery } from "@tanstack/react-query";
import { customerInteractionService } from "@/services/customerInteractionService";

export function useTicketExperienceTimeline(ticketId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["customer-experience", "ticket-timeline", ticketId],
    queryFn: () => customerInteractionService.fetchTicketTimeline(ticketId as string),
    enabled: Boolean(ticketId) && enabled,
    staleTime: 30_000,
    retry: 1,
  });
}

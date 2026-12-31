import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ticket, TicketStatus } from "@/types/helpdesk";
import { ticketService } from "@/services/ticketService";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { prepareOptimistic, restoreQueries, updateItemQuery } from "@/lib/optimisticUpdate";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { statusDarkConfig } from "./ticketDarkStyles";

interface TicketStatusSelectProps {
  ticket: Ticket;
  onTicketUpdated: () => void;
}

export function TicketStatusSelect({ ticket, onTicketUpdated }: TicketStatusSelectProps) {
  const queryClient = useQueryClient();

  const updateStatusMutation = useMutation({
    mutationFn: (status: TicketStatus) => ticketService.updateTicket(ticket.id, { status }),
    onMutate: async (status) => {
      const snapshot = await prepareOptimistic(queryClient, ["ticket", ticket.id]);
      updateItemQuery<Ticket>(queryClient, ["ticket", ticket.id], { status });
      return { snapshot };
    },
    onError: (error: any, _status, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al actualizar el estado");
    },
    onSuccess: () => {
      toast.success("Estado actualizado");
      onTicketUpdated();
    },
  });

  const currentStatus = statusDarkConfig[ticket.status] || statusDarkConfig.nuevo;

  return (
    <Select
      value={ticket.status}
      onValueChange={(value) => updateStatusMutation.mutate(value as TicketStatus)}
      disabled={updateStatusMutation.isPending}
    >
      <SelectTrigger
        className={cn(
          "h-9 w-[160px] rounded-lg border text-sm font-medium focus:ring-indigo-500/60 focus:ring-offset-[#0B0E14]",
          currentStatus.badgeClass,
        )}
      >
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", currentStatus.dotClass)} />
          <SelectValue />
        </div>
      </SelectTrigger>
      <SelectContent className="ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60">
        {Object.entries(statusDarkConfig).map(([value, config]) => (
          <SelectItem
            key={value}
            value={value}
            className="rounded-lg py-2 pl-8 pr-2 text-xs text-slate-200 focus:bg-white/[0.07] focus:text-slate-50"
          >
            <div className="flex items-center gap-2">
              <span className={cn("h-2 w-2 rounded-full", config.dotClass)} />
              {config.label}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

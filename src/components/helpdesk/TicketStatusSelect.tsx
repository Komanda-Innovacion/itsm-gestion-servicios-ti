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

interface TicketStatusSelectProps {
  ticket: Ticket;
  onTicketUpdated: () => void;
}

const statusConfig: Record<string, { label: string; dotColor: string; bgColor: string }> = {
  sin_asignar: {
    label: "Sin Asignar",
    dotColor: "bg-gray-500",
    bgColor: "bg-gray-100 dark:bg-gray-800",
  },
  nuevo: { label: "Nuevo", dotColor: "bg-blue-500", bgColor: "bg-blue-50 dark:bg-blue-950" },
  abierto: { label: "Abierto", dotColor: "bg-amber-500", bgColor: "bg-amber-50 dark:bg-amber-950" },
  pendiente: {
    label: "Pendiente",
    dotColor: "bg-orange-500",
    bgColor: "bg-orange-50 dark:bg-orange-950",
  },
  cerrado: { label: "Cerrado", dotColor: "bg-green-500", bgColor: "bg-green-50 dark:bg-green-950" },
};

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

  const currentStatus = statusConfig[ticket.status] || statusConfig.nuevo;

  return (
    <Select
      value={ticket.status}
      onValueChange={(value) => updateStatusMutation.mutate(value as TicketStatus)}
      disabled={updateStatusMutation.isPending}
    >
      <SelectTrigger className={cn("w-[160px] border-0 font-medium", currentStatus.bgColor)}>
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", currentStatus.dotColor)} />
          <SelectValue />
        </div>
      </SelectTrigger>
      <SelectContent>
        {Object.entries(statusConfig).map(([value, config]) => (
          <SelectItem key={value} value={value}>
            <div className="flex items-center gap-2">
              <span className={cn("h-2 w-2 rounded-full", config.dotColor)} />
              {config.label}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

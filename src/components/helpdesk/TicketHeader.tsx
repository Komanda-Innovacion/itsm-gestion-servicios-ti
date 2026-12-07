import { Ticket, TicketStatus } from "@/types/helpdesk";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutation } from "@tanstack/react-query";
import { ticketService } from "@/services/ticketService";
import { toast } from "sonner";

interface TicketHeaderProps {
  ticket: Ticket;
  onTicketUpdated: () => void;
}

const statusColors: Record<string, string> = {
  nuevo: "bg-blue-500",
  abierto: "bg-yellow-500",
  pendiente: "bg-orange-500",
  cerrado: "bg-green-500",
};

const statusLabels: Record<string, string> = {
  nuevo: "NUEVO",
  abierto: "ABIERTO",
  pendiente: "PENDIENTE",
  cerrado: "CERRADO",
};

export function TicketHeader({ ticket, onTicketUpdated }: TicketHeaderProps) {
  const updateStatusMutation = useMutation({
    mutationFn: (status: TicketStatus) => ticketService.updateTicket(ticket.id, { status }),
    onSuccess: () => {
      toast.success("Estado actualizado");
      onTicketUpdated();
    },
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <CardTitle>{ticket.ticket_number}</CardTitle>
              <Badge className={statusColors[ticket.status] || "bg-gray-500"}>
                {statusLabels[ticket.status] || ticket.status.toUpperCase()}
              </Badge>
            </div>
            <h2 className="text-2xl font-bold">{ticket.title}</h2>
          </div>

          <Select
            value={ticket.status}
            onValueChange={(value) => updateStatusMutation.mutate(value as TicketStatus)}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="nuevo">Nuevo</SelectItem>
              <SelectItem value="abierto">Abierto</SelectItem>
              <SelectItem value="pendiente">Pendiente</SelectItem>
              <SelectItem value="cerrado">Cerrado</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground whitespace-pre-wrap">
          {ticket.description.replace(/<!--\s*email_id:[^>]+-->/g, "").trim()}
        </p>
      </CardContent>
    </Card>
  );
}

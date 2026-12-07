import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Ticket } from "@/types/helpdesk";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { ticketService } from "@/services/ticketService";
import { toast } from "sonner";
import { Trash2, GitMerge, UserPlus, ChevronDown } from "lucide-react";
import { MergeTicketDialog } from "./MergeTicketDialog";
import { DeleteTicketDialog } from "./DeleteTicketDialog";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

interface TicketActionsProps {
  ticket: Ticket;
  onTicketUpdated: () => void;
}

export function TicketActions({ ticket, onTicketUpdated }: TicketActionsProps) {
  const navigate = useNavigate();
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);

  const { data: adminUsers } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, username, role")
        .in("role", ["admin", "tecnico", "owner"])
        .eq("is_active", true);
      if (error) throw error;
      return data;
    },
  });

  const assignMutation = useMutation({
    mutationFn: (userId: string | null) =>
      ticketService.updateTicket(
        ticket.id,
        {
          assigned_to: userId,
          status: userId ? "abierto" : ticket.status,
        },
        false,
      ),
    onSuccess: () => {
      toast.success("Ticket asignado");
      onTicketUpdated();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => ticketService.deleteTicket(ticket.id),
    onSuccess: () => {
      toast.success("Ticket eliminado");
      navigate("/helpdesk/tickets");
    },
  });

  const mergeMutation = useMutation({
    mutationFn: (targetTicketNumber: string) =>
      ticketService.mergeTicket(ticket.id, targetTicketNumber),
    onSuccess: (targetTicket) => {
      toast.success(`Fusionado con ${(targetTicket as any).ticket_number}`);
      navigate(`/helpdesk/tickets/${(targetTicket as any).id}`);
    },
  });

  // Manejo de errores
  useEffect(() => {
    if (assignMutation.isError) toast.error("Error al asignar");
  }, [assignMutation.isError]);

  useEffect(() => {
    if (deleteMutation.isError) toast.error("Error al eliminar");
  }, [deleteMutation.isError]);

  useEffect(() => {
    if (mergeMutation.isError) {
      toast.error((mergeMutation.error as any)?.message || "Error al fusionar");
    }
  }, [mergeMutation.isError, mergeMutation.error]);

  const handleAssign = (userId: string) => {
    assignMutation.mutate(userId === "none" ? null : userId);
  };

  const isMerged = ticket.merged_into !== null;

  return (
    <>
      <Card className="overflow-hidden">
        <Collapsible open={actionsOpen} onOpenChange={setActionsOpen}>
          <CollapsibleTrigger className="flex items-center justify-between w-full p-4 hover:bg-muted/50 transition-colors">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-semibold">Acciones</span>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${actionsOpen ? "rotate-180" : ""}`}
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent className="pt-0 pb-4 space-y-3">
              {/* Assignment */}
              <div className="space-y-1.5">
                <label className="text-xs text-muted-foreground">Asignar a</label>
                <Select
                  value={ticket.assigned_to || "none"}
                  onValueChange={handleAssign}
                  disabled={assignMutation.isPending || isMerged}
                >
                  <SelectTrigger className="h-8 text-sm">
                    <SelectValue placeholder="Sin asignar" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin asignar</SelectItem>
                    {adminUsers?.map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.full_name || user.username}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col gap-1.5 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setMergeDialogOpen(true)}
                  disabled={isMerged || ticket.status === "cerrado"}
                  className="justify-start h-8 text-xs"
                >
                  <GitMerge className="mr-1.5 h-3.5 w-3.5" />
                  Fusionar ticket
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setDeleteDialogOpen(true)}
                  className="justify-start h-8 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Eliminar ticket
                </Button>
              </div>

              {isMerged && (
                <p className="text-xs text-muted-foreground">Ticket fusionado - no modificable</p>
              )}
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>

      <MergeTicketDialog
        open={mergeDialogOpen}
        onOpenChange={setMergeDialogOpen}
        onMerge={(ticketNumber) => mergeMutation.mutate(ticketNumber)}
        isLoading={mergeMutation.isPending}
        currentTicketNumber={ticket.ticket_number}
      />

      <DeleteTicketDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={() => deleteMutation.mutate()}
        isLoading={deleteMutation.isPending}
        ticketNumber={ticket.ticket_number}
      />
    </>
  );
}

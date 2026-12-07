import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Mail, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useSendQuizInvitations } from "@/hooks/useQuizQueries";

interface QuizInvitationsDialogProps {
  gameId: string | null;
  existingInvitations: {
    invitationId: string;
    clientId: string;
    clientName: string;
    clientEmail: string;
    emailedAt: string | null;
    completedAt: string | null;
  }[];
  onClose: () => void;
}

export const QuizInvitationsDialog: React.FC<QuizInvitationsDialogProps> = ({
  gameId,
  existingInvitations,
  onClose,
}) => {
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ["helpdesk-clients-for-quiz"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("helpdesk_clients")
        .select("id, full_name, email")
        .order("full_name");
      if (error) throw error;
      return data;
    },
    enabled: !!gameId,
  });

  const sendMutation = useSendQuizInvitations();

  const filteredClients = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return clients;
    return clients.filter(
      (c) => c.full_name?.toLowerCase().includes(term) || c.email?.toLowerCase().includes(term),
    );
  }, [clients, search]);

  const statusByClientId = useMemo(() => {
    const map = new Map<
      string,
      { invited: boolean; completed: boolean; emailedAt: string | null }
    >();
    for (const inv of existingInvitations) {
      map.set(inv.clientId, {
        invited: true,
        completed: !!inv.completedAt,
        emailedAt: inv.emailedAt,
      });
    }
    return map;
  }, [existingInvitations]);

  if (!gameId) return null;

  const toggleClient = (clientId: string) => {
    setSelectedIds((prev) =>
      prev.includes(clientId) ? prev.filter((id) => id !== clientId) : [...prev, clientId],
    );
  };

  const handleSend = () => {
    sendMutation.mutate(
      { gameId, clientIds: selectedIds },
      {
        onSuccess: () => {
          setSelectedIds([]);
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Invitar clientes</DialogTitle>
          <DialogDescription>
            Se enviará por correo un link único para participar sin iniciar sesión. Los invitados
            previos recibirán nuevamente su enlace.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar cliente…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {selectedIds.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {selectedIds.length} cliente{selectedIds.length === 1 ? "" : "s"} seleccionado
              {selectedIds.length === 1 ? "" : "s"}
            </p>
          )}

          <ScrollArea className="h-72 rounded-md border p-2">
            {isLoading ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Cargando…</p>
            ) : filteredClients.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Sin resultados.</p>
            ) : (
              <ul className="space-y-1">
                {filteredClients.map((client) => {
                  const status = statusByClientId.get(client.id);
                  return (
                    <li key={client.id}>
                      <Label
                        htmlFor={`client-${client.id}`}
                        className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-accent"
                      >
                        <Checkbox
                          id={`client-${client.id}`}
                          checked={selectedIds.includes(client.id)}
                          onCheckedChange={() => toggleClient(client.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {client.full_name}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {client.email}
                          </span>
                        </span>
                        {status && (
                          <Badge variant={status.completed ? "default" : "secondary"}>
                            {status.completed ? "Completó" : "Invitado"}
                          </Badge>
                        )}
                      </Label>
                    </li>
                  );
                })}
              </ul>
            )}
          </ScrollArea>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            onClick={handleSend}
            disabled={sendMutation.isPending || selectedIds.length === 0}
          >
            <Mail className="mr-2 h-4 w-4" />
            {sendMutation.isPending ? "Enviando…" : "Enviar invitaciones"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

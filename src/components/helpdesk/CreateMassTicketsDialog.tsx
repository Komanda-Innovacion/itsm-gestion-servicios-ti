import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Checkbox } from "@/components/ui/checkbox";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { ticketMassService, MassTicketRequest } from "@/services/ticketMassService";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Users, AlertCircle } from "lucide-react";
import { TicketCategory, HelpdeskClient } from "@/types/helpdesk";

interface CreateMassTicketsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTicketsCreated: () => void;
}

export function CreateMassTicketsDialog({
  open,
  onOpenChange,
  onTicketsCreated,
}: CreateMassTicketsDialogProps) {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    priority: "media",
    category_id: "",
    client_ids: [] as string[],
    assigned_to: "",
  });

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    enabled: open,
  });

  const { data: clients } = useQuery({
    queryKey: ["helpdesk-clients"],
    queryFn: () => helpdeskClientService.fetchClients(),
    enabled: open,
  });

  const { data: adminUsers } = useQuery({
    queryKey: ["admin-users"],
    enabled: open,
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

  const massCreateMutation = useMutation({
    mutationFn: () =>
      ticketMassService.createMassTickets({
        ...formData,
        priority: formData.priority as any,
      }),
    onSuccess: (results) => {
      toast.success(
        `Se crearon ${results.success} tickets. ${results.failed > 0 ? `${results.failed} fallaron.` : ""}`,
      );
      if (results.errors.length > 0) {
        console.error("Mass creation errors:", results.errors);
      }
      onTicketsCreated();
      onOpenChange(false);
      setFormData({
        title: "",
        description: "",
        priority: "media",
        category_id: "",
        client_ids: [],
        assigned_to: "",
      });
    },
    onError: () => {
      toast.error("Error al procesar la creación masiva");
    },
  });

  const toggleClientSelection = (clientId: string) => {
    setFormData((prev) => ({
      ...prev,
      client_ids: prev.client_ids.includes(clientId)
        ? prev.client_ids.filter((id) => id !== clientId)
        : [...prev.client_ids, clientId],
    }));
  };

  const selectAllClients = () => {
    if (!clients) return;
    const allIds = clients.map((c: HelpdeskClient) => c.id);
    setFormData((prev) => ({ ...prev, client_ids: allIds }));
  };

  const deselectAllClients = () => {
    setFormData((prev) => ({ ...prev, client_ids: [] }));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Creación Masiva de Tickets</DialogTitle>
          <DialogDescription>
            Crea el mismo ticket para múltiples unidades de negocio/clientes simultáneamente.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-6 py-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="title">Título</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Título del ticket"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="priority">Prioridad</Label>
                <Select
                  value={formData.priority}
                  onValueChange={(value) => setFormData({ ...formData, priority: value })}
                >
                  <SelectTrigger id="priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="baja">Baja</SelectItem>
                    <SelectItem value="media">Media</SelectItem>
                    <SelectItem value="alta">Alta</SelectItem>
                    <SelectItem value="critica">Crítica</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Descripción</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe el problema o solicitud..."
                rows={3}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category">Categoría</Label>
                <Select
                  value={formData.category_id}
                  onValueChange={(value) => setFormData({ ...formData, category_id: value })}
                >
                  <SelectTrigger id="category">
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories?.map((category: TicketCategory) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="assigned_to">Asignar a (opcional)</Label>
                <Select
                  value={formData.assigned_to || "none"}
                  onValueChange={(value) =>
                    setFormData({ ...formData, assigned_to: value === "none" ? "" : value })
                  }
                >
                  <SelectTrigger id="assigned_to">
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
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Seleccionar Clientes / Unidades de Negocio
                </Label>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" onClick={selectAllClients} className="text-xs">
                    Seleccionar Todos
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={deselectAllClients}
                    className="text-xs"
                  >
                    Deseleccionar Todos
                  </Button>
                </div>
              </div>

              <div className="border rounded-md p-3 bg-muted/30">
                <ScrollArea className="h-[250px]">
                  <div className="grid gap-2">
                    {clients?.map((client: HelpdeskClient) => (
                      <div
                        key={client.id}
                        className="flex items-center gap-3 p-2 rounded-sm hover:bg-background transition-colors cursor-pointer"
                        onClick={() => toggleClientSelection(client.id)}
                      >
                        <Checkbox
                          checked={formData.client_ids.includes(client.id)}
                          onCheckedChange={() => toggleClientSelection(client.id)}
                        />
                        <div className="text-sm">
                          <span className="font-medium">{client.full_name}</span>
                          <span className="text-muted-foreground ml-2">
                            ({client.business_units?.name || "Sin unidad"})
                          </span>
                        </div>
                      </div>
                    ))}
                    {clients?.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground text-sm">
                        No se encontraron clientes
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </div>
              {formData.client_ids.length === 0 && (
                <div className="flex items-center gap-2 text-xs text-amber-600 px-1">
                  <AlertCircle className="h-3 w-3" />
                  <span>Debes seleccionar al menos un cliente.</span>
                </div>
              )}
            </div>
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={massCreateMutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            onClick={() => massCreateMutation.mutate()}
            disabled={
              !formData.title ||
              !formData.description ||
              !formData.category_id ||
              formData.client_ids.length === 0 ||
              massCreateMutation.isPending
            }
          >
            {massCreateMutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creando Tickets...
              </>
            ) : (
              `Crear ${formData.client_ids.length} Tickets`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

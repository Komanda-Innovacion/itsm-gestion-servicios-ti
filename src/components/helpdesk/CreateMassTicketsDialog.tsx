import { useMemo, useState } from "react";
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
import { Loader2, Users, AlertCircle, Search } from "lucide-react";
import { TicketCategory, HelpdeskClient } from "@/types/helpdesk";
import { cn } from "@/lib/utils";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_BUTTON_PRIMARY,
  TICKET_INPUT,
  TICKET_LABEL,
  TICKET_MODAL_BODY,
  TICKET_MODAL_CONTENT,
  TICKET_MODAL_DESCRIPTION,
  TICKET_MODAL_FOOTER,
  TICKET_MODAL_HEADER,
  TICKET_MODAL_TITLE,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
  TICKET_TEXTAREA,
} from "./ticketModalStyles";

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

  const [clientSearch, setClientSearch] = useState("");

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

  const filteredClients = useMemo(() => {
    const query = clientSearch.trim().toLowerCase();
    if (!query) return clients ?? [];
    return (clients ?? []).filter((client: HelpdeskClient) => {
      const unitName = client.business_units?.name ?? "";
      return (
        client.full_name.toLowerCase().includes(query) ||
        unitName.toLowerCase().includes(query)
      );
    });
  }, [clients, clientSearch]);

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
      setClientSearch("");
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
      <DialogContent className={TICKET_MODAL_CONTENT}>
        <DialogHeader className={TICKET_MODAL_HEADER}>
          <DialogTitle className={TICKET_MODAL_TITLE}>Creación Masiva de Tickets</DialogTitle>
          <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
            Crea el mismo ticket para múltiples unidades de negocio/clientes simultáneamente.
          </DialogDescription>
        </DialogHeader>

        <div className={TICKET_MODAL_BODY}>
          <div className="space-y-5 pb-1">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="title" className={TICKET_LABEL}>Título</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Título del ticket"
                  className={TICKET_INPUT}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="priority" className={TICKET_LABEL}>Prioridad</Label>
                <Select
                  value={formData.priority}
                  onValueChange={(value) => setFormData({ ...formData, priority: value })}
                >
                  <SelectTrigger id="priority" className={TICKET_SELECT_TRIGGER}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className={TICKET_SELECT_CONTENT}>
                    <SelectItem value="baja" className={TICKET_SELECT_ITEM}>Baja</SelectItem>
                    <SelectItem value="media" className={TICKET_SELECT_ITEM}>Media</SelectItem>
                    <SelectItem value="alta" className={TICKET_SELECT_ITEM}>Alta</SelectItem>
                    <SelectItem value="critica" className={TICKET_SELECT_ITEM}>Crítica</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className={TICKET_LABEL}>Descripción</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe el problema o solicitud..."
                rows={3}
                className={TICKET_TEXTAREA}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category" className={TICKET_LABEL}>Categoría</Label>
                <Select
                  value={formData.category_id}
                  onValueChange={(value) => setFormData({ ...formData, category_id: value })}
                >
                  <SelectTrigger id="category" className={TICKET_SELECT_TRIGGER}>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent className={TICKET_SELECT_CONTENT}>
                    {categories?.map((category: TicketCategory) => (
                      <SelectItem key={category.id} value={category.id} className={TICKET_SELECT_ITEM}>
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: category.color || "#888" }}
                          />
                          {category.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="assigned_to" className={TICKET_LABEL}>Asignar a (opcional)</Label>
                <Select
                  value={formData.assigned_to || "none"}
                  onValueChange={(value) =>
                    setFormData({ ...formData, assigned_to: value === "none" ? "" : value })
                  }
                >
                  <SelectTrigger id="assigned_to" className={TICKET_SELECT_TRIGGER}>
                    <SelectValue placeholder="Sin asignar" />
                  </SelectTrigger>
                  <SelectContent className={TICKET_SELECT_CONTENT}>
                    <SelectItem value="none" className={TICKET_SELECT_ITEM}>Sin asignar</SelectItem>
                    {adminUsers?.map((user) => (
                      <SelectItem key={user.id} value={user.id} className={TICKET_SELECT_ITEM}>
                        {user.full_name || user.username}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className={cn(TICKET_LABEL, "flex items-center gap-2")}>
                  <Users className="h-4 w-4 text-slate-400" />
                  Seleccionar Clientes / Unidades de Negocio
                </Label>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={selectAllClients}
                    className="h-8 px-2 text-xs text-slate-300 hover:bg-white/[0.06] hover:text-slate-100"
                  >
                    Seleccionar Todos
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={deselectAllClients}
                    className="h-8 px-2 text-xs text-slate-300 hover:bg-white/[0.06] hover:text-slate-100"
                  >
                    Deseleccionar Todos
                  </Button>
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <Input
                  id="client-search"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder="Buscar cliente o unidad de negocio..."
                  aria-label="Buscar cliente o unidad de negocio"
                  className={cn(TICKET_INPUT, "pl-9")}
                />
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-2">
                <ScrollArea className="h-[250px]">
                  <div className="grid gap-1">
                    {filteredClients.map((client: HelpdeskClient) => {
                      const checked = formData.client_ids.includes(client.id);
                      return (
                        <div
                          key={client.id}
                          className={cn(
                            "flex items-center gap-3 rounded-lg px-2 py-2 transition-colors cursor-pointer hover:bg-white/[0.06]",
                            checked && "bg-indigo-500/10",
                          )}
                          onClick={() => toggleClientSelection(client.id)}
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={() => toggleClientSelection(client.id)}
                            onClick={(e) => e.stopPropagation()}
                            className="border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600 data-[state=checked]:text-white"
                          />
                          <div className="min-w-0 text-sm">
                            <span className="font-medium text-slate-100">{client.full_name}</span>
                            <span className="ml-2 text-xs text-slate-400">
                              ({client.business_units?.name || "Sin unidad"})
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {filteredClients.length === 0 && (
                      <div className="py-6 text-center text-xs text-slate-500">
                        No se encontraron clientes
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </div>
              {formData.client_ids.length === 0 && (
                <div className="flex items-center gap-2 px-1 text-xs text-amber-400">
                  <AlertCircle className="h-3 w-3" />
                  <span>Debes seleccionar al menos un cliente.</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className={TICKET_MODAL_FOOTER}>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={massCreateMutation.isPending}
            className={TICKET_BUTTON_OUTLINE}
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
            className={TICKET_BUTTON_PRIMARY}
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

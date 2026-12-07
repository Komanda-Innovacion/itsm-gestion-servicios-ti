import { useState, useMemo, useEffect } from "react";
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
import { Combobox } from "@/components/ui/combobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ticketService } from "@/services/ticketService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { fetchActiveAssetsForTicket } from "@/services/assetService";
import { useTicketClassification } from "@/hooks/useTicketClassification";
import { useDebounceSubmit } from "@/hooks/useDebounceSubmit";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Monitor, Sparkles, Loader2, X, AlertTriangle } from "lucide-react";
import { TicketCategory, HelpdeskClient } from "@/types/helpdesk";

interface CreateTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTicketCreated: () => void;
}

export function CreateTicketDialog({
  open,
  onOpenChange,
  onTicketCreated,
}: CreateTicketDialogProps) {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    priority: "media",
    category_id: "",
    client_id: "",
    assigned_to: "",
    asset_id: "",
  });

  // Hook de clasificación con IA
  const {
    suggestion,
    isLoading: isClassifying,
    classify,
    clearSuggestion,
  } = useTicketClassification();

  // Hook para prevenir double-submit
  const { isSubmitting, submit: debouncedSubmit } = useDebounceSubmit({ delay: 1500 });

  // Efecto para clasificar cuando cambia el título o descripción
  useEffect(() => {
    const timer = setTimeout(() => {
      if (formData.title.length >= 2 || formData.description.length >= 5) {
        classify(formData.title, formData.description);
      }
    }, 500); // Debounce de 0.5 segundos

    return () => clearTimeout(timer);
  }, [formData.title, formData.description, classify]);

  const CONFIDENCE_AUTO_APPLY = 0.5;
  const CONFIDENCE_LOW_WARNING = 0.3;

  // Cuando hay sugerencia, aplicar automáticamente la categoría
  useEffect(() => {
    if (suggestion && !formData.category_id) {
      if (suggestion.confidence >= CONFIDENCE_AUTO_APPLY) {
        setFormData((prev) => ({ ...prev, category_id: suggestion.category_id }));
      }
    }
  }, [suggestion]);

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

  // Fetch admin/technician users for assignment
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

  // Get selected client details
  const selectedClient = useMemo(() => {
    return clients?.find((c: HelpdeskClient) => c.id === formData.client_id);
  }, [clients, formData.client_id]);

  // Get selected category details
  const selectedCategory = useMemo(() => {
    return categories?.find((c: TicketCategory) => c.id === formData.category_id);
  }, [categories, formData.category_id]);

  // Check if category requires asset
  const categoryRequiresAsset = selectedCategory?.requires_asset !== false;

  // Fetch assets based on client selection
  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: [
      "assets-for-ticket",
      selectedClient?.business_unit_id,
      selectedClient?.has_global_asset_access,
    ],
    queryFn: () =>
      fetchActiveAssetsForTicket(
        selectedClient?.business_unit_id || null,
        selectedClient?.has_global_asset_access || false,
      ),
    enabled: !!selectedClient && categoryRequiresAsset,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      ticketService.createTicket({
        ...formData,
        priority: formData.priority as any,
        assigned_to: formData.assigned_to || null,
        asset_id:
          categoryRequiresAsset && formData.asset_id && formData.asset_id !== "none"
            ? formData.asset_id
            : null,
        categoria_sugerida_id: suggestion?.category_id || null,
      }),
    onSuccess: () => {
      toast.success("Ticket creado exitosamente");
      onTicketCreated();
      onOpenChange(false);
      setFormData({
        title: "",
        description: "",
        priority: "media",
        category_id: "",
        client_id: "",
        assigned_to: "",
        asset_id: "",
      });
      clearSuggestion();
    },
    onError: () => {
      toast.error("Error al crear el ticket");
    },
  });

  // Reset asset_id when client changes
  const handleClientChange = (clientId: string) => {
    setFormData({ ...formData, client_id: clientId, asset_id: "" });
  };

  // Reset asset_id when category changes to one that doesn't require asset
  const handleCategoryChange = (categoryId: string) => {
    const category = categories?.find((c: TicketCategory) => c.id === categoryId);
    if (category?.requires_asset === false) {
      setFormData({ ...formData, category_id: categoryId, asset_id: "" });
    } else {
      setFormData({ ...formData, category_id: categoryId });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Crear Nuevo Ticket</DialogTitle>
          <DialogDescription>
            Completa los detalles del ticket para registrarlo en el sistema.
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className="flex-1 pr-4">
          <div className="space-y-4 pb-4">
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
              <Label htmlFor="description">Descripción</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe el problema o solicitud..."
                rows={4}
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="client">Cliente</Label>
                <Combobox
                  value={formData.client_id}
                  onChange={handleClientChange}
                  options={
                    clients?.map((client: HelpdeskClient) => ({
                      value: client.id,
                      label: `${client.full_name} - ${client.email}`,
                    })) || []
                  }
                  placeholder="Seleccionar cliente"
                  searchPlaceholder="Buscar cliente..."
                  emptyText="No se encontró el cliente."
                  className="w-full"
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

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="category">Categoría</Label>
                <Select value={formData.category_id} onValueChange={handleCategoryChange}>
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

                {/* Indicador de clasificación con IA */}
                {isClassifying && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    <span>Analizando con IA...</span>
                  </div>
                )}

                {suggestion && (
                  <div className="space-y-1">
                    <div
                      className="flex items-center gap-2 text-sm px-3 py-2 rounded-md border"
                      style={{
                        backgroundColor: `${suggestion.category_color}15`,
                        borderColor: suggestion.category_color,
                      }}
                    >
                      <Sparkles
                        className="h-4 w-4 shrink-0"
                        style={{ color: suggestion.category_color }}
                      />
                      <span style={{ color: suggestion.category_color }}>
                        IA sugiere: {suggestion.category_name}
                      </span>
                      <span
                        className={`text-xs ml-auto font-medium ${
                          suggestion.confidence < CONFIDENCE_LOW_WARNING
                            ? "text-red-500"
                            : suggestion.confidence < CONFIDENCE_AUTO_APPLY
                              ? "text-amber-500"
                              : "text-muted-foreground"
                        }`}
                      >
                        {Math.round(suggestion.confidence * 100)}% confianza
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearSuggestion();
                          setFormData((prev) => ({ ...prev, category_id: "" }));
                        }}
                        className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {suggestion.confidence < CONFIDENCE_AUTO_APPLY && !formData.category_id && (
                      <div className="flex items-center gap-2 text-xs text-amber-600 px-1">
                        <AlertTriangle className="h-3 w-3" />
                        <span>Confianza baja. Selecciona una categoría manualmente o </span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormData((prev) => ({
                              ...prev,
                              category_id: suggestion.category_id,
                            }))
                          }
                          className="underline hover:no-underline font-medium"
                        >
                          aplicar de todas formas
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="assigned_to">Asignar a (opcional)</Label>
                <Combobox
                  value={formData.assigned_to}
                  onChange={(value) => setFormData({ ...formData, assigned_to: value })}
                  options={[
                    { value: "", label: "Sin asignar" },
                    ...(adminUsers?.map((user) => ({
                      value: user.id,
                      label: user.full_name || user.username || "Usuario",
                    })) || []),
                  ]}
                  placeholder="Sin asignar"
                  searchPlaceholder="Buscar usuario..."
                  emptyText="No se encontró el usuario."
                  className="w-full"
                />
              </div>
            </div>

            {/* Asset Selection - Only show if client is selected and category requires asset */}
            {formData.client_id && formData.category_id && categoryRequiresAsset && (
              <div className="space-y-2">
                <Label htmlFor="asset" className="flex items-center gap-2">
                  <Monitor className="h-4 w-4" />
                  Equipo Afectado
                </Label>
                <Combobox
                  value={formData.asset_id}
                  onChange={(value) => setFormData({ ...formData, asset_id: value })}
                  options={[
                    { value: "", label: "N/A (No aplica)" },
                    ...(assets?.map((asset: any) => ({
                      value: asset.id,
                      label: `${asset.brand} ${asset.model} - ${asset.serial_number}`,
                    })) || []),
                  ]}
                  placeholder="Seleccionar equipo"
                  searchPlaceholder="Buscar equipo..."
                  emptyText={assetsLoading ? "Cargando..." : "No se encontraron equipos"}
                  className="w-full"
                />
              </div>
            )}
          </div>
        </ScrollArea>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              debouncedSubmit(async () => {
                await createMutation.mutateAsync();
              });
            }}
            disabled={
              !formData.title || !formData.description || !formData.client_id || isSubmitting
            }
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creando...
              </>
            ) : (
              "Crear Ticket"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

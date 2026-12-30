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
import { ContactLookupCombobox } from "./ContactLookupCombobox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ticketService } from "@/services/ticketService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { contactService } from "@/services/b2b";
import { fetchActiveAssetsForTicket } from "@/services/assetService";
import { useTicketClassification } from "@/hooks/useTicketClassification";
import { useDebounceSubmit } from "@/hooks/useDebounceSubmit";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Monitor, Sparkles, Loader2, X, AlertTriangle, Shield, AlertCircle, Info } from "lucide-react";
import {
  TicketCategory,
  Contact,
  AccessibleBranch,
  IncidentSeverity,
  INTERACTION_CHANNEL_OPTIONS,
  INTERACTION_ROLE_OPTIONS,
  type InteractionChannel,
  type InteractionRole,
} from "@/types/helpdesk";
import { getCalculatedPriorityConfig, getPolicyPlanConfig, formatSLADueAt } from "@/types/helpdesk";
import { cn } from "@/lib/utils";

interface CreateTicketDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTicketCreated: () => void;
}

const INCIDENT_SEVERITIES: { value: IncidentSeverity; label: string; description: string; icon: React.ReactNode }[] = [
  { value: "critical", label: "Crítica - Operación detenida / Caja caída", description: "Impacto total en la operación, requiere respuesta inmediata", icon: <AlertCircle className="h-4 w-4 text-red-500" /> },
  { value: "high", label: "Alta - Degradación severa", description: "Funcionalidad principal afectada, workaround parcial", icon: <AlertTriangle className="h-4 w-4 text-orange-500" /> },
  { value: "medium", label: "Media - Incidente estándar", description: "Problema funcional con workaround disponible", icon: <Info className="h-4 w-4 text-blue-500" /> },
  { value: "low", label: "Baja - Consulta / Mejora", description: "Solicitud de información, mejora o incidente menor", icon: <Shield className="h-4 w-4 text-gray-500" /> },
];

export function CreateTicketDialog({
  open,
  onOpenChange,
  onTicketCreated,
}: CreateTicketDialogProps) {
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    category_id: "",
    contact_id: "",
    branch_id: "",
    assigned_to: "",
    asset_id: "",
    incident_severity: "medium" as IncidentSeverity,
    interaction_channel: "" as InteractionChannel | "",
    interaction_role: "" as InteractionRole | "",
  });

  // Auto-calculated fields (read-only in UI)
  const [calculatedPriority, setCalculatedPriority] = useState<{
    calculated_priority: string;
    sla_due_at: string;
    requires_admin_clearance: boolean;
    policy_tier_snapshot: string;
    policy_name: string;
  } | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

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
    }, 500);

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

  // Contacto solicitado elegido vía autocomplete con lookup (búsqueda remota)
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);

  // Fetch accessible branches for selected contact
  const { data: accessibleBranches = [], isLoading: branchesLoading } = useQuery({
    queryKey: ["accessible-branches", formData.contact_id],
    queryFn: () => contactService.getAccessibleBranches(formData.contact_id!),
    enabled: !!formData.contact_id && open,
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

  // Get selected branch details
  const selectedBranch = useMemo(() => {
    return accessibleBranches?.find((b: AccessibleBranch) => b.branch_id === formData.branch_id);
  }, [accessibleBranches, formData.branch_id]);

  // Get selected category details
  const selectedCategory = useMemo(() => {
    return categories?.find((c: TicketCategory) => c.id === formData.category_id);
  }, [categories, formData.category_id]);

  // Check if category requires asset
  const categoryRequiresAsset = selectedCategory?.requires_asset !== false;

  // Fetch assets based on branch selection
  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: ["assets-for-ticket", selectedBranch?.branch_id],
    queryFn: () =>
      fetchActiveAssetsForTicket(selectedBranch?.branch_id || null, false),
    enabled: !!selectedBranch && categoryRequiresAsset,
  });

  // Auto-calculate priority when contact, branch, or severity changes
  useEffect(() => {
    if (!formData.contact_id || !formData.branch_id || !formData.incident_severity) {
      setCalculatedPriority(null);
      return;
    }

    const calculate = async () => {
      setIsCalculating(true);
      try {
        // We'll use the service which calls the RPC
        const { ticketPriorityService } = await import("@/services/ticketPriorityService");
        const result = await ticketPriorityService.calculateForTicketCreation(
          formData.branch_id,
          formData.incident_severity
        );
        setCalculatedPriority(result);
      } catch (err) {
        console.warn("No se pudo calcular prioridad:", err);
        setCalculatedPriority(null);
      } finally {
        setIsCalculating(false);
      }
    };

    calculate();
  }, [formData.contact_id, formData.branch_id, formData.incident_severity]);

  // Al elegir (o crear al vuelo) un contacto se completa el solicitante y
  // se reinicia la sucursal, salvo la precargada por el alta al vuelo
  const handleLookupContactSelected = (contact: Contact, branchId?: string | null) => {
    setSelectedContact(contact);
    setFormData((prev) => ({ ...prev, contact_id: contact.id, branch_id: branchId || "" }));
    setCalculatedPriority(null);
  };

  const handleLookupContactCleared = () => {
    setSelectedContact(null);
    setFormData((prev) => ({ ...prev, contact_id: "", branch_id: "" }));
    setCalculatedPriority(null);
  };

  // Autocompletado de sucursal: si el contacto solo tiene una accesible, se elige sola
  useEffect(() => {
    if (
      formData.contact_id &&
      !formData.branch_id &&
      accessibleBranches.length === 1
    ) {
      setFormData((prev) => ({ ...prev, branch_id: accessibleBranches[0].branch_id }));
    }
  }, [formData.contact_id, formData.branch_id, accessibleBranches]);

  // Reset branch_id when category changes to one that doesn't require asset
  const handleCategoryChange = (categoryId: string) => {
    const category = categories?.find((c: TicketCategory) => c.id === categoryId);
    if (category?.requires_asset === false) {
      setFormData((prev) => ({ ...prev, category_id: categoryId, asset_id: "" }));
    } else {
      setFormData((prev) => ({ ...prev, category_id: categoryId }));
    }
  };

  const createMutation = useMutation({
    mutationFn: () =>
      ticketService.createTicket({
        ...formData,
        priority: "media" as any, // legacy field, not used for new model
        assigned_to: formData.assigned_to || null,
        asset_id:
          categoryRequiresAsset && formData.asset_id && formData.asset_id !== "none"
            ? formData.asset_id
            : null,
        categoria_sugerida_id: suggestion?.category_id || null,
        // New B2B fields
        contact_id: formData.contact_id || null,
        branch_id: formData.branch_id || null,
        incident_severity: formData.incident_severity,
        // Declaración explícita de comunicación documentada (opcional)
        interaction_channel: formData.interaction_channel || null,
        interaction_role: formData.interaction_role || null,
        // Calculated fields will be set by the service via RPC
      }),
    onSuccess: () => {
      toast.success("Ticket creado exitosamente");
      onTicketCreated();
      onOpenChange(false);
      setFormData({
        title: "",
        description: "",
        category_id: "",
        contact_id: "",
        branch_id: "",
        assigned_to: "",
        asset_id: "",
        incident_severity: "medium",
        interaction_channel: "",
        interaction_role: "",
      });
      setSelectedContact(null);
      setCalculatedPriority(null);
      clearSuggestion();
    },
    onError: (error) => {
      const mensaje = (error as { message?: string } | null)?.message;
      toast.error(
        "Error al crear el ticket",
        mensaje ? { description: mensaje } : undefined,
      );
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle>Crear Nuevo Ticket</DialogTitle>
          <DialogDescription>
            Selecciona el contacto y sucursal para calcular automáticamente la prioridad y SLA según la póliza.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto pr-4">
          <div className="space-y-4 pb-4">
            <div className="space-y-2">
              <Label htmlFor="title">Título *</Label>
              <Input
                id="title"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Título del ticket"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Descripción *</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe el problema o solicitud..."
                rows={4}
                required
              />
            </div>

            {/* Clasificación explícita de la comunicación documentada (opcional) */}
            <div className="space-y-3 rounded-lg border bg-muted/20 p-3">
              <div>
                <p className="text-sm font-medium">Comunicación con el cliente (opcional)</p>
                <p className="text-xs text-muted-foreground">
                  Si documentaste un correo, llamada, WhatsApp o atención presencial, selecciona
                  el canal real para que se analice como experiencia. Si no indicas canal y rol,
                  la descripción no se analizará como experiencia. El canal Manual no implica
                  voz del cliente por sí solo.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="interaction_channel">Canal de atención</Label>
                  <Select
                    value={formData.interaction_channel || "unspecified"}
                    onValueChange={(value) =>
                      setFormData((prev) => ({
                        ...prev,
                        interaction_channel: value === "unspecified" ? "" : (value as InteractionChannel),
                      }))
                    }
                  >
                    <SelectTrigger id="interaction_channel">
                      <SelectValue placeholder="No especificado" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unspecified">No especificado</SelectItem>
                      {INTERACTION_CHANNEL_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="interaction_role">Contenido de la descripción</Label>
                  <Select
                    value={formData.interaction_role || "unspecified"}
                    onValueChange={(value) =>
                      setFormData((prev) => ({
                        ...prev,
                        interaction_role: value === "unspecified" ? "" : (value as InteractionRole),
                      }))
                    }
                  >
                    <SelectTrigger id="interaction_role">
                      <SelectValue placeholder="Sin clasificar" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unspecified">Sin clasificar</SelectItem>
                      {INTERACTION_ROLE_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Solo se analiza como voz del cliente cuando se indica un canal y que la
                descripción documenta una comunicación del cliente. Las notas internas no se
                analizan; el canal y el rol se guardan de forma independiente.
              </p>
            </div>

            {/* Contact Selection: autocomplete con búsqueda remota + alta al vuelo */}
            <div className="space-y-2">
              <Label htmlFor="contact">Contacto / Usuario Solicitante *</Label>
              <ContactLookupCombobox
                inputId="contact"
                value={formData.contact_id}
                onContactSelected={handleLookupContactSelected}
                onClear={handleLookupContactCleared}
              />
            </div>

            {/* Branch Selection - only show after contact selected */}
            {formData.contact_id && (
              <div className="space-y-2">
                <Label htmlFor="branch" className="flex items-center gap-1">
                  Sucursal / Unidad de Negocio *
                  {branchesLoading && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                </Label>
                <Combobox
                  value={formData.branch_id}
                  onChange={(value) => {
                    setFormData((prev) => ({ ...prev, branch_id: value }));
                    setCalculatedPriority(null);
                  }}
                  options={[
                    { value: "", label: "Seleccionar sucursal..." },
                    ...(accessibleBranches?.map((branch: AccessibleBranch) => ({
                      value: branch.branch_id,
                      label: `${branch.branch_name} (${branch.account_name})`,
                    })) || []),
                  ]}
                  placeholder="Seleccionar sucursal"
                  searchPlaceholder="Buscar sucursal..."
                  emptyText={branchesLoading ? "Cargando..." : "No hay sucursales accesibles para este contacto"}
                  className="w-full"
                />
              </div>
            )}

            {/* Policy Badge & Calculated Priority - show when branch selected */}
            {formData.branch_id && selectedBranch && (
              <div className="space-y-3 p-4 rounded-lg border bg-muted/30">
                <div className="flex items-center gap-3 flex-wrap">
                  {/* Policy Badge */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">Póliza:</span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium border",
                        selectedBranch.policy_color_hex
                      )}
                      style={{
                        backgroundColor: `${selectedBranch.policy_color_hex}15`,
                        borderColor: selectedBranch.policy_color_hex,
                        color: selectedBranch.policy_color_hex,
                      }}
                    >
                      {selectedBranch.policy_name}
                      {selectedBranch.is_expired && (
                        <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
                          <AlertCircle className="h-3 w-3" />
                          VENCIDA
                        </span>
                      )}
                      {selectedBranch.account_is_delinquent && (
                        <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-700">
                          <AlertTriangle className="h-3 w-3" />
                          CUENTA MOROSA
                        </span>
                      )}
                    </span>
                  </div>

                  {/* SLA Info */}
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>SLA respuesta: {selectedBranch.policy_sla_response_minutes} min</span>
                    <span className="text-gray-300">|</span>
                    <span>Peso prioridad: {selectedBranch.policy_priority_weight}</span>
                  </div>
                </div>

                {/* Incident Severity Selector */}
                <div className="space-y-2">
                  <Label htmlFor="severity" className="flex items-center gap-1">
                    Severidad del Incidente *
                    <Info className="h-3 w-3 text-muted-foreground" aria-label="La severidad combinada con la póliza determina la prioridad final" />
                  </Label>
                  <Select
                    value={formData.incident_severity}
                    onValueChange={(value) => setFormData((prev) => ({ ...prev, incident_severity: value as IncidentSeverity }))}
                    disabled={isCalculating}
                  >
                    <SelectTrigger id="severity">
                      <SelectValue placeholder="Seleccionar severidad" />
                    </SelectTrigger>
                    <SelectContent>
                      {INCIDENT_SEVERITIES.map((sev) => (
                        <SelectItem key={sev.value} value={sev.value}>
                          <div className="flex flex-col gap-1 min-w-[280px]">
                            <span className="flex items-center gap-2 font-medium">
                              {sev.icon}
                              {sev.label}
                            </span>
                            <span className="text-xs text-muted-foreground pl-6">{sev.description}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Calculated Priority Display */}
                {isCalculating && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Calculando prioridad y SLA...</span>
                  </div>
                )}

                {calculatedPriority && !isCalculating && (
                  <div className="space-y-2 pt-2 border-t">
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="text-xs font-medium text-muted-foreground">Prioridad calculada:</span>
                      <span className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium border",
                        calculatedPriority.requires_admin_clearance
                          ? "bg-red-100 text-red-700 border-red-300"
                          : "bg-primary/10 text-primary border-primary"
                      )}>
                        {calculatedPriority.calculated_priority.replace("_", " ")}
                        {calculatedPriority.requires_admin_clearance && (
                          <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700">
                            <Shield className="h-3 w-3" />
                            REQUIERE AUTORIZACIÓN ADMIN
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 text-sm text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        <Info className="h-3 w-3" />
                        SLA límite: {formatSLADueAt(calculatedPriority.sla_due_at).text}
                        {formatSLADueAt(calculatedPriority.sla_due_at).isWarning && (
                          <span className="text-amber-600 font-medium">(⚠ Próximo a vencer)</span>
                        )}
                        {formatSLADueAt(calculatedPriority.sla_due_at).isOverdue && (
                          <span className="text-red-600 font-medium">(🔴 VENCIDO)</span>
                        )}
                      </span>
                      <span className="flex items-center gap-1">
                        <Shield className="h-3 w-3" />
                        Plan: {calculatedPriority.policy_name}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Category Selection */}
            <div className="space-y-2">
              <Label htmlFor="category">Categoría *</Label>
              <Select value={formData.category_id} onValueChange={handleCategoryChange}>
                <SelectTrigger id="category">
                  <SelectValue placeholder="Seleccionar categoría" />
                </SelectTrigger>
                <SelectContent>
                  {categories?.map((category: TicketCategory) => (
                    <SelectItem key={category.id} value={category.id}>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: category.color || "#888" }}
                        />
                        {category.name}
                      </div>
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
                      className={cn(
                        "text-xs ml-auto font-medium",
                        suggestion.confidence < CONFIDENCE_LOW_WARNING
                          ? "text-red-500"
                          : suggestion.confidence < CONFIDENCE_AUTO_APPLY
                            ? "text-amber-500"
                            : "text-muted-foreground"
                      )}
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

            {/* Asset Selection */}
            {formData.category_id && categoryRequiresAsset && (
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

            {/* Assignment */}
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
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              debouncedSubmit(async () => {
                // onError ya muestra el toast; evitar que el rechazo quede
                // como promesa sin manejar en consola.
                await createMutation.mutateAsync().catch(() => undefined);
              });
            }}
            disabled={
              !formData.title ||
              !formData.description ||
              !formData.contact_id ||
              !formData.branch_id ||
              !formData.category_id ||
              isSubmitting ||
              isCalculating
            }
          >
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creando...
              </>
            ) : isCalculating ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Calculando prioridad...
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
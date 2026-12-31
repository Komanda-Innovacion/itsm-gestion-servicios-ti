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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectLabel,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Combobox } from "@/components/ui/combobox";
import { ContactLookupCombobox } from "./ContactLookupCombobox";
import { Phone, Mail, Clock, User, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  TicketChannel,
  TicketCategory,
  PhoneAttentionResult,
  PhoneAttentionType,
  Contact,
  AccessibleBranch,
} from "@/types/helpdesk";
import { phoneAttentionService } from "@/services/phoneAttentionService";
import { contactService } from "@/services/contactService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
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
  TICKET_SECTION_TITLE,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
  TICKET_TEXTAREA,
} from "./ticketModalStyles";

interface PhoneAttentionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTicketCreated: () => void;
}

const ATTENTION_TYPES: { value: PhoneAttentionType; label: string; description: string }[] = [
  { value: "support", label: "Soporte técnico", description: "Resolución de problemas técnicos" },
  { value: "consultation", label: "Consulta", description: "Preguntas informativas o aclaratorias" },
  { value: "configuration", label: "Configuración", description: "Configuración de equipos o servicios" },
  { value: "incident", label: "Incidencia", description: "Reporte de fallas o problemas" },
  { value: "request", label: "Solicitud", description: "Petición de servicios o cambios" },
  { value: "follow_up", label: "Seguimiento", description: "Continuación de atenciones previas" },
];

const ATTENTION_RESULTS: { value: PhoneAttentionResult; label: string; description: string; color: string }[] = [
  { 
    value: "resolved", 
    label: "Resuelto durante la llamada", 
    description: "El problema fue solucionado en la misma llamada",
    color: "bg-green-500"
  },
  { 
    value: "partially_resolved", 
    label: "Parcialmente resuelto", 
    description: "Se resolvió parcialmente, queda pendiente",
    color: "bg-amber-500"
  },
  { 
    value: "requires_follow_up", 
    label: "Requiere seguimiento", 
    description: "Se necesita continuar con más trabajo",
    color: "bg-blue-500"
  },
];

interface PhoneAttentionFormData {
  contact_id: string;
  branch_id: string;
  title: string;
  description: string;
  category_id: string;
  incident_severity: "critical" | "high" | "medium" | "low";
  assigned_to: string;
  // Call details
  call_date: string;
  call_start_time: string;
  call_end_time: string;
  call_duration_minutes: string | number;
  receiver_technician_id: string;
  // Attention details
  attention_type: PhoneAttentionType;
  result: PhoneAttentionResult;
  diagnosis: string;
  activities_performed: string;
  solution_applied: string;
  notes: string;
}

export function PhoneAttentionDialog({
  open,
  onOpenChange,
  onTicketCreated,
}: PhoneAttentionDialogProps) {
  const [formData, setFormData] = useState<PhoneAttentionFormData>({
    contact_id: "",
    branch_id: "",
    title: "",
    description: "",
    category_id: "",
    incident_severity: "medium",
    assigned_to: "",
    // Call details
    call_date: new Date().toISOString(),
    call_start_time: "",
    call_end_time: "",
    call_duration_minutes: "",
    receiver_technician_id: "",
    // Attention details
    attention_type: "support",
    result: "requires_follow_up",
    diagnosis: "",
    activities_performed: "",
    solution_applied: "",
    notes: "",
  });

  // Contacto solicitado elegido vía autocomplete con lookup (búsqueda remota)
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);

  // Fetch branches for selected contact
  const { data: accessibleBranches = [] } = useQuery({
    queryKey: ["accessible-branches", formData.contact_id],
    queryFn: () => contactService.getAccessibleBranches(formData.contact_id),
    enabled: !!formData.contact_id,
  });

  // Fetch technicians for assignment
  const { data: technicians } = useQuery({
    queryKey: ["technicians"],
    queryFn: () => phoneAttentionService.fetchTechnicians(),
  });

  // Categorías del ticket (opcional)
  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    enabled: open,
  });

  // Calculado duración automáticamente cuando hay horarios.
  // Si la hora fin es menor que la de inicio, la llamada cruzó medianoche.
  const calculatedDuration = useMemo(() => {
    if (formData.call_start_time && formData.call_end_time) {
      const start = new Date(`1970-01-01T${formData.call_start_time}`);
      const end = new Date(`1970-01-01T${formData.call_end_time}`);
      let diffMinutes = Math.round((end.getTime() - start.getTime()) / 60000);
      if (diffMinutes < 0) diffMinutes += 1440;
      return diffMinutes;
    }
    return null;
  }, [formData.call_start_time, formData.call_end_time]);

  // Al elegir (o crear al vuelo) un contacto se completa el solicitante y
  // se reinicia la sucursal, salvo la precargada por el alta al vuelo
  const handleLookupContactSelected = (contact: Contact, branchId?: string | null) => {
    setSelectedContact(contact);
    setFormData((prev) => ({ ...prev, contact_id: contact.id, branch_id: branchId || "" }));
  };

  const handleLookupContactCleared = () => {
    setSelectedContact(null);
    setFormData((prev) => ({ ...prev, contact_id: "", branch_id: "" }));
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

  const createMutation = useMutation({
    mutationFn: (data: PhoneAttentionFormData) => {
      const manualDuration =
        data.call_duration_minutes !== "" && data.call_duration_minutes !== null
          ? Number(data.call_duration_minutes)
          : null;
      const duration =
        manualDuration !== null && Number.isFinite(manualDuration)
          ? manualDuration
          : calculatedDuration;
      return phoneAttentionService.createTicketWithPhoneAttention({
        contact_id: data.contact_id,
        branch_id: data.branch_id,
        title: data.title,
        description: data.description,
        category_id: data.category_id || null,
        incident_severity: data.incident_severity,
        assigned_to: data.assigned_to || undefined,
        call_date: data.call_date,
        call_start_time: data.call_start_time || undefined,
        call_end_time: data.call_end_time || undefined,
        call_duration_minutes: duration !== null && duration >= 0 ? duration : undefined,
        receiver_technician_id: data.receiver_technician_id || undefined,
        attention_type: data.attention_type,
        result: data.result,
        diagnosis: data.diagnosis || undefined,
        activities_performed: data.activities_performed || undefined,
        solution_applied: data.solution_applied || undefined,
        notes: data.notes || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Llamada registrada");
      onTicketCreated();
      onOpenChange(false);
      setFormData({
        contact_id: "",
        branch_id: "",
        title: "",
        description: "",
        category_id: "",
        incident_severity: "medium",
        assigned_to: "",
        call_date: new Date().toISOString(),
        call_start_time: "",
        call_end_time: "",
        call_duration_minutes: "",
        receiver_technician_id: "",
        attention_type: "support",
        result: "requires_follow_up",
        diagnosis: "",
        activities_performed: "",
        solution_applied: "",
        notes: "",
      });
      setSelectedContact(null);
    },
    onError: (error: any) => {
      toast.error(error?.message || "Error al registrar la llamada");
    },
  });

  const handleSubmit = () => {
    if (!formData.contact_id || !formData.branch_id) {
      toast.error("Selecciona un contacto y sucursal");
      return;
    }
    if (!formData.title.trim()) {
      toast.error("El título es obligatorio");
      return;
    }
    if (!formData.description.trim()) {
      toast.error("La descripción es obligatoria");
      return;
    }
    createMutation.mutate(formData);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={TICKET_MODAL_CONTENT}>
        <DialogHeader className={TICKET_MODAL_HEADER}>
          <DialogTitle className={TICKET_MODAL_TITLE}>Registrar llamada</DialogTitle>
          <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
            Registra detalles de la llamada y crea un ticket automáticamente.
          </DialogDescription>
        </DialogHeader>

        <div className={TICKET_MODAL_BODY}>
          <div className="space-y-6 pb-1">
            {/* Información del solicitante */}
            <div className="space-y-4">
              <h3 className={TICKET_SECTION_TITLE}>Información del solicitante</h3>

              {/* Autocomplete con búsqueda remota + alta al vuelo */}
              <div className="space-y-2">
                <Label htmlFor="contact" className={TICKET_LABEL}>
                  Contacto / Usuario Solicitante *
                </Label>
                <ContactLookupCombobox
                  inputId="contact"
                  value={formData.contact_id}
                  onContactSelected={handleLookupContactSelected}
                  onClear={handleLookupContactCleared}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="branch" className={TICKET_LABEL}>Sucursal *</Label>
                <Combobox
                  value={formData.branch_id}
                  onChange={(value) => setFormData({ ...formData, branch_id: value })}
                  options={
                    accessibleBranches?.map((b: AccessibleBranch) => ({
                      value: b.branch_id,
                      label: `${b.branch_name} (${b.account_name})`,
                    })) || []
                  }
                  placeholder={
                    formData.contact_id
                      ? "Seleccionar sucursal"
                      : "Selecciona primero un contacto"
                  }
                  searchPlaceholder="Buscar sucursal..."
                  emptyText="No hay sucursales accesibles para este contacto"
                  disabled={!formData.contact_id}
                  className={cn(TICKET_SELECT_TRIGGER, "w-full justify-between font-normal")}
                />
              </div>
            </div>

            {/* Información del ticket */}
            <div className="space-y-4">
              <h3 className={TICKET_SECTION_TITLE}>Información del ticket</h3>

              <div className="space-y-2">
                <Label htmlFor="title" className={TICKET_LABEL}>Título *</Label>
                <Input
                  id="title"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Título del ticket"
                  className={TICKET_INPUT}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description" className={TICKET_LABEL}>Descripción / Problema reportado *</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe el problema o solicitud que reportó el usuario..."
                  rows={4}
                  className={TICKET_TEXTAREA}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="category" className={TICKET_LABEL}>Categoría</Label>
                <Select
                  value={formData.category_id || "none"}
                  onValueChange={(v) =>
                    setFormData({ ...formData, category_id: v === "none" ? "" : v })
                  }
                >
                  <SelectTrigger id="category" className={TICKET_SELECT_TRIGGER}>
                    <SelectValue placeholder="Sin categoría" />
                  </SelectTrigger>
                  <SelectContent className={TICKET_SELECT_CONTENT}>
                    <SelectItem value="none" className={TICKET_SELECT_ITEM}>
                      Sin categoría
                    </SelectItem>
                    {categories?.map((category: TicketCategory) => (
                      <SelectItem
                        key={category.id}
                        value={category.id}
                        className={TICKET_SELECT_ITEM}
                      >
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
            </div>

            {/* Información de la llamada */}
            <div className="space-y-4">
              <h3 className={cn(TICKET_SECTION_TITLE, "flex items-center gap-2")}>
                <Phone className="h-4 w-4 text-slate-400" />
                Información de la llamada
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="call_date" className={TICKET_LABEL}>Fecha de atención *</Label>
                  <Input
                    type="datetime-local"
                    value={formData.call_date.split("T")[0] + "T" + formData.call_date.split("T")[1]?.split(".")[0] || ""}
                    onChange={(e) => setFormData({ ...formData, call_date: e.target.value || new Date().toISOString() })}
                    className={cn(TICKET_INPUT, "[color-scheme:dark]")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="call_start_time" className={TICKET_LABEL}>Hora inicio</Label>
                  <Input
                    type="time"
                    value={formData.call_start_time}
                    onChange={(e) => setFormData({ ...formData, call_start_time: e.target.value })}
                    className={cn(TICKET_INPUT, "[color-scheme:dark]")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="call_end_time" className={TICKET_LABEL}>Hora fin</Label>
                  <Input
                    type="time"
                    value={formData.call_end_time}
                    onChange={(e) => setFormData({ ...formData, call_end_time: e.target.value })}
                    className={cn(TICKET_INPUT, "[color-scheme:dark]")}
                  />
                </div>
              </div>

              {/* Duración calculada o manual */}
              <div className="space-y-2">
                <Label htmlFor="call_duration_minutes" className={TICKET_LABEL}>
                  Duración {calculatedDuration !== null ? `(calculada: ${calculatedDuration} min)` : "(opcional)"}
                </Label>
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  value={formData.call_duration_minutes || (calculatedDuration?.toString() || "")}
                  onChange={(e) => setFormData({ ...formData, call_duration_minutes: e.target.value })}
                  placeholder="Minutos"
                  className={TICKET_INPUT}
                />
              </div>
            </div>

            {/* Resultado de la atención */}
            <div className="space-y-4">
              <h3 className={TICKET_SECTION_TITLE}>Resultado de la atención</h3>

              <div className="space-y-2">
                <Label className={TICKET_LABEL}>Tipo de atención *</Label>
                <Select
                  value={formData.attention_type}
                  onValueChange={(v) => setFormData({ ...formData, attention_type: v as PhoneAttentionType })}
                >
                  <SelectTrigger className={TICKET_SELECT_TRIGGER}>
                    <SelectValue placeholder="Seleccionar tipo" />
                  </SelectTrigger>
                  <SelectContent className={TICKET_SELECT_CONTENT}>
                    {ATTENTION_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value} className={TICKET_SELECT_ITEM}>
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-100">{t.label}</span>
                          <span className="text-xs text-slate-400">{t.description}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className={TICKET_LABEL}>Resultado *</Label>
                <div className="grid gap-2">
                  {ATTENTION_RESULTS.map((r) => (
                    <label
                      key={r.value}
                      className={cn(
                        "flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors",
                        formData.result === r.value
                          ? "border-indigo-500/40 bg-indigo-500/10"
                          : "border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.04]",
                      )}
                    >
                      <input
                        type="radio"
                        name="result"
                        value={r.value}
                        checked={formData.result === r.value}
                        onChange={() => setFormData({ ...formData, result: r.value })}
                        className="mt-0.5 accent-indigo-500"
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <div className={cn("h-3 w-3 rounded-full", r.color)} />
                          <span className="text-sm font-medium text-slate-100">{r.label}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{r.description}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Diagnóstico y observaciones */}
            <div className="space-y-4">
              <h3 className={TICKET_SECTION_TITLE}>Detalles de la atención</h3>

              <div className="space-y-2">
                <Label htmlFor="diagnosis" className={TICKET_LABEL}>Diagnóstico inicial</Label>
                <Textarea
                  id="diagnosis"
                  value={formData.diagnosis}
                  onChange={(e) => setFormData({ ...formData, diagnosis: e.target.value })}
                  placeholder="Diagnóstico del problema o causa raíz..."
                  rows={2}
                  className={TICKET_TEXTAREA}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="activities_performed" className={TICKET_LABEL}>Actividades realizadas</Label>
                <Textarea
                  id="activities_performed"
                  value={formData.activities_performed}
                  onChange={(e) => setFormData({ ...formData, activities_performed: e.target.value })}
                  placeholder="Qué se hizo durante la llamada..."
                  rows={2}
                  className={TICKET_TEXTAREA}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="solution_applied" className={TICKET_LABEL}>Solución aplicada</Label>
                <Textarea
                  id="solution_applied"
                  value={formData.solution_applied}
                  onChange={(e) => setFormData({ ...formData, solution_applied: e.target.value })}
                  placeholder="Qué se resolvió o cómo se solucionó el problema..."
                  rows={2}
                  className={TICKET_TEXTAREA}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes" className={TICKET_LABEL}>Observaciones adicionales</Label>
                <Textarea
                  id="notes"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Notas adicionales..."
                  rows={2}
                  className={TICKET_TEXTAREA}
                />
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className={TICKET_MODAL_FOOTER}>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            className={TICKET_BUTTON_OUTLINE}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={createMutation.isPending}
            className={TICKET_BUTTON_PRIMARY}
          >
            {createMutation.isPending ? "Registrando..." : "Registrar atención"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

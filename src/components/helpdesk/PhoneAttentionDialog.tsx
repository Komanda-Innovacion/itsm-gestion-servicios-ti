import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { fetchActiveAssetsForTicket } from "@/services/assetService";
import { phoneAttentionSchema, phoneAttentionService, PHONE_ATTENTION_RESULT_LABELS, PHONE_ATTENTION_TYPE_LABELS, type PhoneAttentionInput } from "@/services/phoneAttentionService";
import type { HelpdeskClient, TicketCategory } from "@/types/helpdesk";
import { supabase } from "@/integrations/supabase/client";

interface PhoneAttentionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}

const toIso = (value: string) => (value ? new Date(value).toISOString() : null);
const defaultValues: PhoneAttentionInput = {
  title: "", description: "", priority: "media", categoryId: "", clientId: "", assetId: null,
  assignedTo: null, attendedAt: new Date().toISOString(), startedAt: null, endedAt: null,
  durationMinutes: null, receiverId: "", technicianId: "", contactPhone: null, attentionType: "support",
  userReport: "", technicalObservations: null, diagnosis: null, activities: null, solution: null,
  additionalObservations: null, result: "follow_up", pendingWork: null,
};

function ErrorText({ message }: { message?: string }) {
  return message ? <p role="alert" className="text-xs text-destructive">{message}</p> : null;
}

export function PhoneAttentionDialog({ open, onOpenChange, onCreated }: PhoneAttentionDialogProps) {
  const { control, register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm<PhoneAttentionInput>({
    resolver: zodResolver(phoneAttentionSchema), defaultValues,
  });
  const clientId = watch("clientId");
  const startedAt = watch("startedAt");
  const endedAt = watch("endedAt");
  const result = watch("result");
  const { data: categories = [] } = useQuery({ queryKey: ["ticket-categories"], queryFn: () => ticketCategoryService.fetchCategories(), enabled: open });
  const { data: clients = [] } = useQuery({ queryKey: ["helpdesk-clients"], queryFn: () => helpdeskClientService.fetchClients(), enabled: open });
  const { data: technicians = [] } = useQuery({
    queryKey: ["phone-attention-technicians"], enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, full_name, username, role").in("role", ["admin", "tecnico", "owner"]).eq("is_active", true);
      if (error) throw error;
      return data;
    },
  });
  const currentClient = clients.find((client: HelpdeskClient) => client.id === clientId);
  const { data: assets = [], isLoading: assetsLoading } = useQuery({
    queryKey: ["phone-attention-assets", currentClient?.business_unit_id, currentClient?.has_global_asset_access],
    queryFn: () => fetchActiveAssetsForTicket(currentClient?.business_unit_id ?? null, currentClient?.has_global_asset_access ?? false),
    enabled: open && Boolean(currentClient),
  });

  useEffect(() => {
    if (!startedAt || !endedAt) return;
    const minutes = Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60000);
    if (minutes >= 0) setValue("durationMinutes", minutes, { shouldValidate: true });
  }, [endedAt, setValue, startedAt]);

  const mutation = useMutation({
    mutationFn: (values: PhoneAttentionInput) => phoneAttentionService.create(values),
    onSuccess: () => { toast.success("Atención telefónica registrada"); reset(defaultValues); onCreated(); onOpenChange(false); },
    onError: (error: Error) => toast.error(error.message || "No se pudo registrar la atención telefónica"),
  });

  const onSubmit = (values: PhoneAttentionInput) => mutation.mutate({ ...values, attendedAt: toIso(values.attendedAt)!, startedAt: toIso(values.startedAt ?? ""), endedAt: toIso(values.endedAt ?? "") });
  const fieldError = (name: keyof PhoneAttentionInput) => errors[name]?.message;
  const technicianOptions = technicians.map((item) => ({ value: item.id, label: item.full_name || item.username || "Usuario" }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[92vh] flex flex-col">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Phone className="h-5 w-5" />Registrar atención telefónica</DialogTitle><DialogDescription>Documenta la llamada y conserva su trazabilidad en el ticket central.</DialogDescription></DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="min-h-0 flex flex-col" aria-label="Registro de atención telefónica">
          <ScrollArea className="flex-1 pr-4"><div className="space-y-6 pb-5">
            <fieldset className="space-y-3"><legend className="text-sm font-semibold">Información del solicitante</legend>
              <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="phone-client">Usuario solicitante *</Label><Controller name="clientId" control={control} render={({ field }) => <Combobox value={field.value} onChange={(value) => { field.onChange(value); const client = clients.find((item: HelpdeskClient) => item.id === value); setValue("contactPhone", client?.phone ?? null); }} options={clients.map((client: HelpdeskClient) => ({ value: client.id, label: `${client.full_name} · ${client.email}` }))} placeholder="Seleccionar usuario" searchPlaceholder="Buscar por nombre o correo..." emptyText="No se encontró el usuario." />} /><ErrorText message={fieldError("clientId")} /></div>
              <div className="space-y-2"><Label>Sucursal</Label><Input value={currentClient?.business_units?.name ?? "Se autocompleta al seleccionar el usuario"} readOnly aria-readonly="true" /></div></div>
              <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="contactPhone">Número de contacto</Label><Input id="contactPhone" inputMode="tel" autoComplete="tel" {...register("contactPhone")} /></div><div className="space-y-2"><Label>Activo relacionado</Label><Controller name="assetId" control={control} render={({ field }) => <Combobox value={field.value ?? ""} onChange={(value) => field.onChange(value || null)} options={assets.map((asset: { id: string; brand: string; model: string; serial_number: string }) => ({ value: asset.id, label: `${asset.brand} ${asset.model} · ${asset.serial_number}` }))} placeholder="No aplica" searchPlaceholder="Buscar activo..." emptyText={assetsLoading ? "Cargando..." : "No se encontraron activos."} />} /></div></div>
            </fieldset>

            <fieldset className="space-y-3"><legend className="text-sm font-semibold">Información de la llamada</legend>
              <div className="grid gap-4 md:grid-cols-3"><div className="space-y-2"><Label htmlFor="attendedAt">Fecha y hora *</Label><Input id="attendedAt" type="datetime-local" defaultValue={new Date().toISOString().slice(0, 16)} onChange={(event) => setValue("attendedAt", new Date(event.target.value).toISOString(), { shouldValidate: true })} /></div><div className="space-y-2"><Label htmlFor="startedAt">Hora de inicio</Label><Input id="startedAt" type="datetime-local" onChange={(event) => setValue("startedAt", event.target.value ? new Date(event.target.value).toISOString() : null, { shouldValidate: true })} /></div><div className="space-y-2"><Label htmlFor="endedAt">Hora de finalización</Label><Input id="endedAt" type="datetime-local" onChange={(event) => setValue("endedAt", event.target.value ? new Date(event.target.value).toISOString() : null, { shouldValidate: true })} /></div></div>
              <div className="grid gap-4 md:grid-cols-3"><div className="space-y-2"><Label htmlFor="durationMinutes">Duración (minutos)</Label><Input id="durationMinutes" type="number" min="0" inputMode="numeric" {...register("durationMinutes", { setValueAs: (value) => value === "" ? null : Number(value) })} /><ErrorText message={fieldError("durationMinutes")} /></div><div className="space-y-2"><Label>Técnico receptor *</Label><Controller name="receiverId" control={control} render={({ field }) => <Combobox value={field.value} onChange={field.onChange} options={technicianOptions} placeholder="Seleccionar técnico" searchPlaceholder="Buscar técnico..." emptyText="No se encontró el técnico." />} /><ErrorText message={fieldError("receiverId")} /></div><div className="space-y-2"><Label>Técnico responsable *</Label><Controller name="technicianId" control={control} render={({ field }) => <Combobox value={field.value} onChange={field.onChange} options={technicianOptions} placeholder="Seleccionar técnico" searchPlaceholder="Buscar técnico..." emptyText="No se encontró el técnico." />} /><ErrorText message={fieldError("technicianId")} /></div></div>
              <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label>Tipo de atención *</Label><Controller name="attentionType" control={control} render={({ field }) => <Select value={field.value} onValueChange={field.onChange}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(PHONE_ATTENTION_TYPE_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>} /></div><div className="space-y-2"><Label>Asignar seguimiento</Label><Controller name="assignedTo" control={control} render={({ field }) => <Combobox value={field.value ?? ""} onChange={(value) => field.onChange(value || null)} options={technicianOptions} placeholder="Sin asignar" searchPlaceholder="Buscar técnico..." emptyText="No se encontró el técnico." />} /></div></div>
            </fieldset>

            <fieldset className="space-y-3"><legend className="text-sm font-semibold">Información de la incidencia</legend><div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="title">Asunto *</Label><Input id="title" maxLength={255} {...register("title")} /><ErrorText message={fieldError("title")} /></div><div className="space-y-2"><Label>Categoría *</Label><Controller name="categoryId" control={control} render={({ field }) => <Select value={field.value} onValueChange={field.onChange}><SelectTrigger><SelectValue placeholder="Seleccionar categoría" /></SelectTrigger><SelectContent>{categories.map((category: TicketCategory) => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent></Select>} /><ErrorText message={fieldError("categoryId")} /></div></div><div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label>Prioridad *</Label><Controller name="priority" control={control} render={({ field }) => <Select value={field.value} onValueChange={field.onChange}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{[["baja", "Baja"], ["media", "Media"], ["alta", "Alta"], ["critica", "Crítica"]].map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>} /></div><div className="space-y-2"><Label htmlFor="description">Descripción del problema *</Label><Textarea id="description" rows={3} {...register("description")} /><ErrorText message={fieldError("description")} /></div></div></fieldset>

            <fieldset className="space-y-3"><legend className="text-sm font-semibold">Diagnóstico y actividades</legend><div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label htmlFor="userReport">Relato del usuario *</Label><Textarea id="userReport" rows={4} {...register("userReport")} /><ErrorText message={fieldError("userReport")} /></div><div className="space-y-2"><Label htmlFor="technicalObservations">Observaciones técnicas</Label><Textarea id="technicalObservations" rows={4} {...register("technicalObservations")} /></div><div className="space-y-2"><Label htmlFor="diagnosis">Diagnóstico del técnico</Label><Textarea id="diagnosis" rows={4} {...register("diagnosis")} /></div><div className="space-y-2"><Label htmlFor="activities">Actividades realizadas</Label><Textarea id="activities" rows={4} {...register("activities")} /></div><div className="space-y-2"><Label htmlFor="solution">Solución aplicada</Label><Textarea id="solution" rows={4} {...register("solution")} /></div><div className="space-y-2"><Label htmlFor="additionalObservations">Observaciones adicionales</Label><Textarea id="additionalObservations" rows={4} {...register("additionalObservations")} /></div></div></fieldset>

            <fieldset className="space-y-3"><legend className="text-sm font-semibold">Resultado de la atención</legend><Controller name="result" control={control} render={({ field }) => <RadioGroup value={field.value} onValueChange={field.onChange} className="grid gap-2 md:grid-cols-3">{Object.entries(PHONE_ATTENTION_RESULT_LABELS).map(([value, label]) => <label key={value} className="flex min-h-12 items-center gap-2 rounded-md border p-3 cursor-pointer"><RadioGroupItem value={value} id={`result-${value}`} /><span>{label}</span></label>)}</RadioGroup>} /><div className="space-y-2"><Label htmlFor="pendingWork">Pendiente / siguiente paso {result !== "resolved" ? "*" : ""}</Label><Textarea id="pendingWork" rows={3} {...register("pendingWork")} /><ErrorText message={fieldError("pendingWork")} /></div></fieldset>
          </div></ScrollArea>
          <DialogFooter className="pt-4"><Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Cancelar</Button><Button type="submit" disabled={mutation.isPending}>{mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Registrar atención</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

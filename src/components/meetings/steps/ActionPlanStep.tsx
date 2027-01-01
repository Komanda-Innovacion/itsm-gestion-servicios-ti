import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, X, GripVertical } from "lucide-react";
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_INPUT,
  GESTION_LABEL,
  GESTION_PANEL,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
} from "@/components/gestion/gestionStyles";

interface ActionPlanStepProps {
  profiles: { id: string; full_name: string | null; role: string }[];
}

export function ActionPlanStep({ profiles }: ActionPlanStepProps) {
  const form = useFormContext();
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "action_items",
  });

  const attendees = useWatch({ control: form.control, name: "attendees" }) || [];

  const assignablePeople = attendees.map((a: any) => {
    if (a.user_id) {
      const profile = profiles.find((p) => p.id === a.user_id);
      return { id: profile?.id || a.user_id, full_name: profile?.full_name || "Usuario" };
    }
    return { id: a.guest_name || "guest", full_name: a.guest_name || "Invitado" };
  });

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold tracking-tight text-slate-100">Plan de acción</h3>
          <InfoTooltip label="Ayuda sobre el plan de acción">
            Tareas derivadas de la reunión. Al publicar la minuta se pueden sincronizar como
            acuerdos y dar seguimiento con su fecha límite.
          </InfoTooltip>
        </div>
        <p className="mt-0.5 text-xs text-slate-400">
          Registra tareas con responsable, fecha límite y prioridad.
        </p>
      </div>

      <div className="space-y-2.5">
        {fields.map((field, index) => (
          <div key={field.id} className={cn(GESTION_PANEL, "flex items-start gap-2 p-3")}>
            <GripVertical className="mt-2.5 h-4 w-4 shrink-0 text-slate-600" />
            <div className="flex-1 space-y-2.5">
              <FormField
                control={form.control}
                name={`action_items.${index}.description`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Tarea / Acción pendiente *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Ej: Enviar propuesta de presupuesto"
                        className={cn(GESTION_INPUT, "h-8")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-2.5 md:grid-cols-3">
                <FormField
                  control={form.control}
                  name={`action_items.${index}.assigned_to`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Responsable</FormLabel>
                      <Select
                        value={field.value || ""}
                        onValueChange={(v) => field.onChange(v || null)}
                      >
                        <FormControl>
                          <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "h-8")}>
                            <SelectValue placeholder="Seleccionar..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className={GESTION_SELECT_CONTENT}>
                          {assignablePeople.map((p) => (
                            <SelectItem
                              key={p.id}
                              value={p.id}
                              className={GESTION_SELECT_ITEM}
                            >
                              {p.full_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`action_items.${index}.deadline`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Fecha límite</FormLabel>
                      <FormControl>
                        <Input
                          type="date"
                          {...field}
                          value={field.value || ""}
                          onChange={(e) => field.onChange(e.target.value || null)}
                          className={cn(GESTION_INPUT, "h-8 tabular-nums")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name={`action_items.${index}.priority`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Prioridad</FormLabel>
                      <Select value={field.value || "media"} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "h-8")}>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className={GESTION_SELECT_CONTENT}>
                          <SelectItem value="baja" className={GESTION_SELECT_ITEM}>
                            Baja
                          </SelectItem>
                          <SelectItem value="media" className={GESTION_SELECT_ITEM}>
                            Media
                          </SelectItem>
                          <SelectItem value="alta" className={GESTION_SELECT_ITEM}>
                            Alta
                          </SelectItem>
                          <SelectItem value="urgente" className={GESTION_SELECT_ITEM}>
                            Urgente
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Eliminar acción ${index + 1}`}
              className={cn(GESTION_BUTTON_GHOST, "mt-2 h-7 w-7 hover:text-rose-400")}
              onClick={() => remove(index)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
        {fields.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-slate-500">
            Sin acciones capturadas. Agrega las tareas que surjan de la reunión.
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            append({ description: "", assigned_to: null, deadline: null, priority: "media" })
          }
          className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
        >
          <Plus className="h-3.5 w-3.5" /> Agregar acción
        </Button>
      </div>
    </div>
  );
}

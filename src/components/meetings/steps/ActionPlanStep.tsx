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
        <h3 className="text-lg font-medium">Plan de acción</h3>
        <p className="text-sm text-muted-foreground">
          Registra las tareas derivadas de la reunión con responsable y fecha límite.
        </p>
      </div>

      <div className="space-y-3">
        {fields.map((field, index) => (
          <div key={field.id} className="flex gap-2 items-start p-3 rounded-lg border">
            <GripVertical className="h-5 w-5 text-muted-foreground mt-2 shrink-0" />
            <div className="flex-1 space-y-2">
              <FormField
                control={form.control}
                name={`action_items.${index}.description`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">Tarea / Acción pendiente *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Ej: Enviar propuesta de presupuesto"
                        className="h-9"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid gap-2 md:grid-cols-3">
                <FormField
                  control={form.control}
                  name={`action_items.${index}.assigned_to`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Responsable</FormLabel>
                      <Select
                        value={field.value || ""}
                        onValueChange={(v) => field.onChange(v || null)}
                      >
                        <FormControl>
                          <SelectTrigger className="h-9">
                            <SelectValue placeholder="Seleccionar..." />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {assignablePeople.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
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
                      <FormLabel className="text-xs">Fecha límite</FormLabel>
                      <FormControl>
                        <Input
                          type="date"
                          {...field}
                          value={field.value || ""}
                          onChange={(e) => field.onChange(e.target.value || null)}
                          className="h-9"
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
                      <FormLabel className="text-xs">Prioridad</FormLabel>
                      <Select value={field.value || "media"} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="baja">Baja</SelectItem>
                          <SelectItem value="media">Media</SelectItem>
                          <SelectItem value="alta">Alta</SelectItem>
                          <SelectItem value="urgente">Urgente</SelectItem>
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
              className="h-8 w-8 mt-2"
              onClick={() => remove(index)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            append({ description: "", assigned_to: null, deadline: null, priority: "media" })
          }
        >
          <Plus className="h-4 w-4 mr-1" /> Agregar acción
        </Button>
      </div>
    </div>
  );
}

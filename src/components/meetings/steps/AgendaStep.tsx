import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Plus, X, GripVertical } from "lucide-react";
import { RichTextEditor } from "@/components/ui/rich-text-editor";
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_INPUT,
  GESTION_LABEL,
  GESTION_PANEL,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

export function AgendaStep() {
  const form = useFormContext();
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "agenda_items",
  });

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold tracking-tight text-slate-100">Agenda del día</h3>
          <InfoTooltip label="Ayuda sobre la agenda">
            Temas planeados para la reunión. La duración es opcional y se usa como referencia.
          </InfoTooltip>
        </div>
        <p className="mt-0.5 text-xs text-slate-400">Temas principales a abordar en la reunión.</p>
      </div>

      <div className="space-y-2.5">
        {fields.map((field, index) => (
          <div key={field.id} className={cn(GESTION_PANEL, "flex items-start gap-2 p-3")}>
            <GripVertical className="mt-2.5 h-4 w-4 shrink-0 text-slate-600" />
            <div className="flex-1 space-y-2.5">
              <div className="grid gap-2.5 md:grid-cols-3">
                <div className="md:col-span-2">
                  <FormField
                    control={form.control}
                    name={`agenda_items.${index}.title`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className={GESTION_LABEL}>Tema</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="Título del tema"
                            className={cn(GESTION_INPUT, "h-8")}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name={`agenda_items.${index}.duration_minutes`}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className={GESTION_LABEL}>Duración (min)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={1}
                          {...field}
                          value={field.value || ""}
                          onChange={(e) =>
                            field.onChange(e.target.value ? parseInt(e.target.value) : null)
                          }
                          className={cn(GESTION_INPUT, "h-8 tabular-nums")}
                          placeholder="30"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name={`agenda_items.${index}.description`}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Descripción</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value || ""}
                        placeholder="Descripción del tema..."
                        className={cn(GESTION_TEXTAREA, "min-h-[56px] text-xs")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Eliminar tema ${index + 1}`}
              className={cn(GESTION_BUTTON_GHOST, "mt-2 h-7 w-7 hover:text-rose-400")}
              onClick={() => remove(index)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
        {fields.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-center text-xs text-slate-500">
            Sin temas capturados. Agrega el primero para estructurar la agenda.
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            append({
              title: "",
              description: "",
              sort_order: fields.length,
              duration_minutes: null,
            })
          }
          className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
        >
          <Plus className="h-3.5 w-3.5" /> Agregar tema
        </Button>
      </div>

      <div className="space-y-4 border-t border-white/[0.06] pt-4">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold tracking-tight text-slate-100">
            Resumen de la discusión
          </h3>
          <InfoTooltip label="Ayuda sobre el resumen">
            Usa la barra de herramientas para dar formato a los puntos clave y decisiones.
          </InfoTooltip>
        </div>
        <FormField
          control={form.control}
          name="summary"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Puntos clave discutidos</FormLabel>
              <FormControl>
                <RichTextEditor
                  content={field.value || ""}
                  onChange={field.onChange}
                  placeholder="Describe los puntos clave discutidos en la reunión..."
                  appearance="komanda"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="decisions"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={GESTION_LABEL}>Decisiones tomadas</FormLabel>
              <FormControl>
                <RichTextEditor
                  content={field.value || ""}
                  onChange={field.onChange}
                  placeholder="Describe las decisiones que se tomaron..."
                  appearance="komanda"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </div>
  );
}

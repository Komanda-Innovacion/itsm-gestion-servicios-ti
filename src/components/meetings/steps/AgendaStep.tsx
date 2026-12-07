import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { Plus, X, GripVertical } from "lucide-react";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

export function AgendaStep() {
  const form = useFormContext();
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "agenda_items",
  });

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-medium mb-2">Agenda del día</h3>
        <p className="text-sm text-muted-foreground">
          Temas principales que se planearon abordar en la reunión.
        </p>
      </div>

      <div className="space-y-3">
        {fields.map((field, index) => (
          <div key={field.id} className="flex gap-2 items-start p-3 rounded-lg border">
            <GripVertical className="h-5 w-5 text-muted-foreground mt-2 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="grid gap-2 md:grid-cols-3">
                <div className="md:col-span-2">
                  <FormField
                    control={form.control}
                    name={`agenda_items.${index}.title`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Tema</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Título del tema" className="h-9" />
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
                      <FormLabel className="text-xs">Duración (min)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={1}
                          {...field}
                          value={field.value || ""}
                          onChange={(e) =>
                            field.onChange(e.target.value ? parseInt(e.target.value) : null)
                          }
                          className="h-9"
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
                    <FormLabel className="text-xs">Descripción</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value || ""}
                        placeholder="Descripción del tema..."
                        className="min-h-[60px]"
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
            append({
              title: "",
              description: "",
              sort_order: fields.length,
              duration_minutes: null,
            })
          }
        >
          <Plus className="h-4 w-4 mr-1" /> Agregar tema
        </Button>
      </div>

      <div className="space-y-4 pt-4 border-t">
        <h3 className="text-lg font-medium">Resumen de la discusión</h3>
        <FormField
          control={form.control}
          name="summary"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Puntos clave discutidos</FormLabel>
              <FormControl>
                <RichTextEditor
                  content={field.value || ""}
                  onChange={field.onChange}
                  placeholder="Describe los puntos clave discutidos en la reunión..."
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
              <FormLabel>Decisiones tomadas</FormLabel>
              <FormControl>
                <RichTextEditor
                  content={field.value || ""}
                  onChange={field.onChange}
                  placeholder="Describe las decisiones que se tomaron..."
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

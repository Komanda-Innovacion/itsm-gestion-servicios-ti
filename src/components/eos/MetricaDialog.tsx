import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { metricaSchema, type MetricaFormValues } from "@/schemas/eosSchema";
import type { EosMetrica, EosPerfil } from "@/types/eos";
import { DIRECCIONES_METRICA, ETIQUETAS_DIRECCION } from "@/lib/eos";

interface MetricaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  metrica: EosMetrica | null;
  perfiles: EosPerfil[];
  guardando?: boolean;
  onSubmit: (valores: MetricaFormValues) => Promise<void> | void;
}

export function MetricaDialog({
  open,
  onOpenChange,
  metrica,
  perfiles,
  guardando = false,
  onSubmit,
}: MetricaDialogProps) {
  const form = useForm<MetricaFormValues>({
    resolver: zodResolver(metricaSchema),
    defaultValues: {
      nombre: "",
      descripcion: "",
      unidad: "",
      meta: null,
      direccion: "mayor_mejor",
      owner_id: null,
      orden: 0,
      activo: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (metrica) {
      form.reset({
        nombre: metrica.nombre,
        descripcion: metrica.descripcion ?? "",
        unidad: metrica.unidad ?? "",
        meta: metrica.meta,
        direccion: metrica.direccion,
        owner_id: metrica.owner_id,
        orden: metrica.orden,
        activo: metrica.activo,
      });
    } else {
      form.reset({
        nombre: "",
        descripcion: "",
        unidad: "",
        meta: null,
        direccion: "mayor_mejor",
        owner_id: null,
        orden: 0,
        activo: true,
      });
    }
  }, [open, metrica, form]);

  const manejarEnvio = form.handleSubmit(async (valores) => {
    try {
      await onSubmit(valores);
    } catch {
      // El error se notifica desde la página.
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{metrica ? "Editar métrica" : "Nueva métrica"}</DialogTitle>
          <DialogDescription>
            Define una métrica semanal activa para el Scorecard.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={manejarEnvio} className="space-y-4">
            <FormField
              control={form.control}
              name="nombre"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      disabled={guardando}
                      placeholder="Nombre de la métrica"
                      maxLength={200}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="descripcion"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      value={field.value ?? ""}
                      disabled={guardando}
                      rows={2}
                      placeholder="Qué mide y cómo se calcula"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="meta"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Meta</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="any"
                        value={field.value ?? ""}
                        disabled={guardando}
                        onChange={(e) =>
                          field.onChange(e.target.value === "" ? null : Number(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="unidad"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Unidad</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        disabled={guardando}
                        placeholder="%, tickets, horas..."
                        maxLength={40}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="orden"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Orden</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        value={field.value ?? 0}
                        disabled={guardando}
                        onChange={(e) =>
                          field.onChange(e.target.value === "" ? 0 : Number(e.target.value))
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="direccion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dirección</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {DIRECCIONES_METRICA.map((direccion) => (
                          <SelectItem key={direccion} value={direccion}>
                            {ETIQUETAS_DIRECCION[direccion]}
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
                name="owner_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dueño</FormLabel>
                    <Select
                      value={field.value || "__sin_asignar__"}
                      onValueChange={(valor) =>
                        field.onChange(valor === "__sin_asignar__" ? null : valor)
                      }
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="__sin_asignar__">Sin asignar</SelectItem>
                        {perfiles.map((perfil) => (
                          <SelectItem key={perfil.id} value={perfil.id}>
                            {perfil.full_name || perfil.username}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="activo"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-3 space-y-0 rounded-md border p-3">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(valor) => field.onChange(valor === true)}
                      disabled={guardando}
                    />
                  </FormControl>
                  <FormLabel className="font-normal">Métrica activa en el Scorecard</FormLabel>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={guardando}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={guardando}>
                {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {metrica ? "Guardar cambios" : "Crear métrica"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

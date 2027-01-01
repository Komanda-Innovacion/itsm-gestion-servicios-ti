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
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
import { metricaSchema, type MetricaFormValues } from "@/schemas/eosSchema";
import type { EosMetrica, EosPerfil } from "@/types/eos";
import { DIRECCIONES_METRICA, ETIQUETAS_DIRECCION } from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_DIALOG_BODY,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_FOOTER,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
  GESTION_INPUT,
  GESTION_LABEL,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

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
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-2xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>
            {metrica ? "Editar métrica" : "Nueva métrica"}
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Define una métrica semanal activa para el Scorecard.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={manejarEnvio} className="flex min-h-0 flex-1 flex-col">
            <div className={cn(GESTION_DIALOG_BODY, "grid gap-3 sm:grid-cols-2")}>
              <FormField
                control={form.control}
                name="nombre"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel className={GESTION_LABEL}>Nombre *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        disabled={guardando}
                        placeholder="Nombre de la métrica"
                        maxLength={200}
                        className={GESTION_INPUT}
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
                  <FormItem className="sm:col-span-2">
                    <FormLabel className={GESTION_LABEL}>Descripción</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value ?? ""}
                        disabled={guardando}
                        rows={2}
                        placeholder="Qué mide y cómo se calcula"
                        className={cn(GESTION_TEXTAREA, "min-h-[60px]")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="meta"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Meta</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="any"
                        value={field.value ?? ""}
                        disabled={guardando}
                        onChange={(e) =>
                          field.onChange(e.target.value === "" ? null : Number(e.target.value))
                        }
                        className={cn(GESTION_INPUT, "tabular-nums")}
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
                    <FormLabel className={GESTION_LABEL}>Unidad</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        disabled={guardando}
                        placeholder="%, tickets, horas..."
                        maxLength={40}
                        className={GESTION_INPUT}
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
                    <FormLabel className={GESTION_LABEL}>Orden</FormLabel>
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
                        className={cn(GESTION_INPUT, "tabular-nums")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="direccion"
                render={({ field }) => (
                  <FormItem>
                    <div className="flex items-center gap-1">
                      <FormLabel className={GESTION_LABEL}>Dirección</FormLabel>
                      <InfoTooltip label="Qué significa la dirección de la métrica">
                        Indica si un valor mayor es mejor (por ejemplo ingresos) o si un valor menor
                        es mejor (por ejemplo tiempo de respuesta).
                      </InfoTooltip>
                    </div>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        {DIRECCIONES_METRICA.map((direccion) => (
                          <SelectItem
                            key={direccion}
                            value={direccion}
                            className={GESTION_SELECT_ITEM}
                          >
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
                    <FormLabel className={GESTION_LABEL}>Dueño</FormLabel>
                    <Select
                      value={field.value || "__sin_asignar__"}
                      onValueChange={(valor) =>
                        field.onChange(valor === "__sin_asignar__" ? null : valor)
                      }
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        <SelectItem value="__sin_asignar__" className={GESTION_SELECT_ITEM}>
                          Sin asignar
                        </SelectItem>
                        {perfiles.map((perfil) => (
                          <SelectItem
                            key={perfil.id}
                            value={perfil.id}
                            className={GESTION_SELECT_ITEM}
                          >
                            {perfil.full_name || perfil.username}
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
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2.5 space-y-0 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 sm:col-span-2">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(valor) => field.onChange(valor === true)}
                        disabled={guardando}
                        className="border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600"
                      />
                    </FormControl>
                    <FormLabel className="cursor-pointer text-xs font-normal text-slate-300">
                      Métrica activa en el Scorecard
                    </FormLabel>
                  </FormItem>
                )}
              />
            </div>

            <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={guardando}
                className={GESTION_BUTTON_OUTLINE}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={guardando}
                className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
              >
                {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {metrica ? "Guardar cambios" : "Crear métrica"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

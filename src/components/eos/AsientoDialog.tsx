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
import { asientoSchema, type AsientoFormValues } from "@/schemas/eosSchema";
import { asientoGeneraCiclo } from "@/lib/eos";
import type { EosAsiento, EosPerfil } from "@/types/eos";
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

const SIN_PERSONA = "__sin_persona__";
const SIN_JEFE = "__sin_jefe__";

interface AsientoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asiento: EosAsiento | null;
  asientos: EosAsiento[];
  perfiles: EosPerfil[];
  guardando?: boolean;
  onSubmit: (valores: AsientoFormValues) => Promise<void> | void;
}

export function AsientoDialog({
  open,
  onOpenChange,
  asiento,
  asientos,
  perfiles,
  guardando = false,
  onSubmit,
}: AsientoDialogProps) {
  const form = useForm<AsientoFormValues>({
    resolver: zodResolver(asientoSchema),
    defaultValues: {
      nombre_asiento: "",
      persona_id: null,
      reporta_a: null,
      responsabilidad: "",
      orden: 0,
      activo: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    if (asiento) {
      form.reset({
        nombre_asiento: asiento.nombre_asiento,
        persona_id: asiento.persona_id,
        reporta_a: asiento.reporta_a,
        responsabilidad: asiento.responsabilidad ?? "",
        orden: asiento.orden,
        activo: asiento.activo,
      });
    } else {
      form.reset({
        nombre_asiento: "",
        persona_id: null,
        reporta_a: null,
        responsabilidad: "",
        orden: 0,
        activo: true,
      });
    }
  }, [open, asiento, form]);

  const padresDisponibles = asientos
    .filter(
      (candidato) =>
        candidato.id !== asiento?.id &&
        !asientoGeneraCiclo(asientos, asiento?.id ?? null, candidato.id),
    )
    .sort(
      (a, b) =>
        a.orden - b.orden ||
        a.nombre_asiento.localeCompare(b.nombre_asiento, "es", { sensitivity: "base" }),
    );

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
            {asiento ? "Editar asiento" : "Nuevo asiento"}
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Define el asiento, su responsable y a quién reporta.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={manejarEnvio} className="flex min-h-0 flex-1 flex-col">
            <div className={cn(GESTION_DIALOG_BODY, "grid gap-3 sm:grid-cols-2")}>
              <FormField
                control={form.control}
                name="nombre_asiento"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel className={GESTION_LABEL}>Nombre del asiento *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        disabled={guardando}
                        placeholder="Ej. Director de Operaciones"
                        maxLength={150}
                        className={GESTION_INPUT}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="persona_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Persona</FormLabel>
                    <Select
                      value={field.value || SIN_PERSONA}
                      onValueChange={(valor) =>
                        field.onChange(valor === SIN_PERSONA ? null : valor)
                      }
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        <SelectItem value={SIN_PERSONA} className={GESTION_SELECT_ITEM}>
                          Sin asignar (vacante)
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
                name="reporta_a"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Reporta a</FormLabel>
                    <Select
                      value={field.value || SIN_JEFE}
                      onValueChange={(valor) => field.onChange(valor === SIN_JEFE ? null : valor)}
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue placeholder="Sin jefe (raíz)" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        <SelectItem value={SIN_JEFE} className={GESTION_SELECT_ITEM}>
                          Sin jefe (raíz)
                        </SelectItem>
                        {padresDisponibles.map((padre) => (
                          <SelectItem
                            key={padre.id}
                            value={padre.id}
                            className={GESTION_SELECT_ITEM}
                          >
                            {padre.nombre_asiento}
                            {padre.activo ? "" : " (inactivo)"}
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
                name="responsabilidad"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel className={GESTION_LABEL}>Responsabilidad</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value ?? ""}
                        disabled={guardando}
                        rows={3}
                        placeholder="Propósito y resultados de los que responde este asiento"
                        maxLength={2000}
                        className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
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
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2.5 space-y-0 self-end rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                    <FormControl>
                      <Checkbox
                        checked={field.value}
                        disabled={guardando}
                        onCheckedChange={(valor) => field.onChange(valor === true)}
                        className="border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600"
                      />
                    </FormControl>
                    <FormLabel className="cursor-pointer text-xs font-normal text-slate-300">
                      Asiento activo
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
                {asiento ? "Guardar cambios" : "Crear asiento"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

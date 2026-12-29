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
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{asiento ? "Editar asiento" : "Nuevo asiento"}</DialogTitle>
          <DialogDescription>
            Define el asiento del Accountability Chart, su responsable y a quién reporta.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={manejarEnvio} className="space-y-4">
            <FormField
              control={form.control}
              name="nombre_asiento"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre del asiento *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      disabled={guardando}
                      placeholder="Ej. Director de Operaciones"
                      maxLength={150}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="persona_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Persona</FormLabel>
                    <Select
                      value={field.value || SIN_PERSONA}
                      onValueChange={(valor) =>
                        field.onChange(valor === SIN_PERSONA ? null : valor)
                      }
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SIN_PERSONA}>Sin asignar (vacante)</SelectItem>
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

              <FormField
                control={form.control}
                name="reporta_a"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reporta a</FormLabel>
                    <Select
                      value={field.value || SIN_JEFE}
                      onValueChange={(valor) => field.onChange(valor === SIN_JEFE ? null : valor)}
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sin jefe (raíz)" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={SIN_JEFE}>Sin jefe (raíz)</SelectItem>
                        {padresDisponibles.map((padre) => (
                          <SelectItem key={padre.id} value={padre.id}>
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
            </div>

            <FormField
              control={form.control}
              name="responsabilidad"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Responsabilidad</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      value={field.value ?? ""}
                      disabled={guardando}
                      rows={3}
                      placeholder="Propósito y resultados de los que responde este asiento"
                      maxLength={2000}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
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

              <FormField
                control={form.control}
                name="activo"
                render={({ field }) => (
                  <FormItem className="flex flex-col justify-end">
                    <div className="flex items-center gap-2 pb-2">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          disabled={guardando}
                          onCheckedChange={(valor) => field.onChange(valor === true)}
                        />
                      </FormControl>
                      <FormLabel className="cursor-pointer font-normal">Asiento activo</FormLabel>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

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
                {asiento ? "Guardar cambios" : "Crear asiento"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

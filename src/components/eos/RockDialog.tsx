import { useState } from "react";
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
import { rockSchema, type RockFormValues } from "@/schemas/eosSchema";
import type { EosPerfil, EosRock } from "@/types/eos";
import { ESTADOS_ROCK, ETIQUETAS_ESTADO_ROCK } from "@/lib/eos";

interface RockDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rock: EosRock | null;
  trimestre: string;
  perfiles: EosPerfil[];
  guardando?: boolean;
  onSubmit: (valores: RockFormValues, crearAcuerdo: boolean) => Promise<void> | void;
}

export function RockDialog({
  open,
  onOpenChange,
  rock,
  trimestre,
  perfiles,
  guardando = false,
  onSubmit,
}: RockDialogProps) {
  const [crearAcuerdo, setCrearAcuerdo] = useState(false);

  const form = useForm<RockFormValues>({
    resolver: zodResolver(rockSchema),
    defaultValues: {
      titulo: rock?.titulo ?? "",
      descripcion: rock?.descripcion ?? "",
      owner_id: rock?.owner_id ?? "",
      fecha_limite: rock?.fecha_limite ?? "",
      estado: rock?.estado ?? "no_iniciado",
      porcentaje_avance: rock?.porcentaje_avance ?? 0,
    },
  });

  const manejarEnvio = form.handleSubmit(async (valores) => {
    try {
      await onSubmit(valores, crearAcuerdo);
    } catch {
      // El mensaje de error se muestra desde la página.
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{rock ? "Editar Rock" : "Nuevo Rock"}</DialogTitle>
          <DialogDescription>
            Trimestre {trimestre}. Define una meta trimestral con responsable y fecha límite.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={manejarEnvio} className="space-y-4">
            <FormField
              control={form.control}
              name="titulo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      disabled={guardando}
                      placeholder="Nombre del Rock"
                      maxLength={300}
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
                      rows={3}
                      placeholder="Resultado esperado y criterios de cumplimiento"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="owner_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dueño *</FormLabel>
                    <Select
                      value={field.value || undefined}
                      onValueChange={field.onChange}
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecciona un responsable" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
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
                name="fecha_limite"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha límite</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        {...field}
                        value={field.value ?? ""}
                        disabled={guardando}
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
                name="estado"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={guardando}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ESTADOS_ROCK.map((estado) => (
                          <SelectItem key={estado} value={estado}>
                            {ETIQUETAS_ESTADO_ROCK[estado]}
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
                name="porcentaje_avance"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Avance (%)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        step={1}
                        value={field.value ?? 0}
                        disabled={guardando}
                        onChange={(e) => field.onChange(e.target.value === "" ? 0 : Number(e.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {!rock && (
              <div className="flex items-start gap-3 rounded-md border p-3">
                <Checkbox
                  id="crear-acuerdo-rock"
                  checked={crearAcuerdo}
                  onCheckedChange={(estado) => setCrearAcuerdo(estado === true)}
                  disabled={guardando}
                />
                <div className="space-y-1">
                  <label
                    htmlFor="crear-acuerdo-rock"
                    className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                  >
                    Crear acuerdo vinculado
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Al guardar el Rock también se creará un acuerdo en el módulo de Acuerdos y se
                    guardará su vínculo.
                  </p>
                </div>
              </div>
            )}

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
                {rock ? "Guardar cambios" : "Crear Rock"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

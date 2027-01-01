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
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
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
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-2xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>
            {rock ? "Editar Roca" : "Nueva Roca"}
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Trimestre {trimestre}. Define la meta trimestral con responsable y fecha límite.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={manejarEnvio} className="flex min-h-0 flex-1 flex-col">
            <div className={cn(GESTION_DIALOG_BODY, "grid gap-3 sm:grid-cols-2")}>
              <FormField
                control={form.control}
                name="titulo"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel className={GESTION_LABEL}>Título *</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        disabled={guardando}
                        placeholder="Nombre de la Roca"
                        maxLength={300}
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
                        rows={3}
                        placeholder="Resultado esperado y criterios de cumplimiento"
                        className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="owner_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Dueño *</FormLabel>
                    <Select
                      value={field.value || undefined}
                      onValueChange={field.onChange}
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue placeholder="Selecciona un responsable" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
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
                name="fecha_limite"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Fecha límite</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        {...field}
                        value={field.value ?? ""}
                        disabled={guardando}
                        className={cn(GESTION_INPUT, "tabular-nums")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="estado"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Estado</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={guardando}>
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        {ESTADOS_ROCK.map((estado) => (
                          <SelectItem key={estado} value={estado} className={GESTION_SELECT_ITEM}>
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
                    <FormLabel className={GESTION_LABEL}>Avance (%)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        max={100}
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

              {!rock && (
                <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 sm:col-span-2">
                  <Checkbox
                    id="crear-acuerdo-rock"
                    checked={crearAcuerdo}
                    onCheckedChange={(estado) => setCrearAcuerdo(estado === true)}
                    disabled={guardando}
                    className="mt-0.5 border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600"
                  />
                  <div className="flex items-center gap-1">
                    <label
                      htmlFor="crear-acuerdo-rock"
                      className="cursor-pointer text-xs font-medium text-slate-200"
                    >
                      Crear acuerdo vinculado
                    </label>
                    <InfoTooltip label="Qué hace crear un acuerdo vinculado">
                      Al guardar la Roca también se crea un acuerdo en el módulo de Acuerdos y se
                      guarda su vínculo.
                    </InfoTooltip>
                  </div>
                </div>
              )}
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
                {rock ? "Guardar cambios" : "Crear Roca"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

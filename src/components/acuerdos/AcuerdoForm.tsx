import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { acuerdoSchema, type AcuerdoFormValues } from "@/schemas/acuerdoSchema";
import { acuerdoService } from "@/services/acuerdoService";
import { toast } from "sonner";
import { useEffect, useState } from "react";
import type { Acuerdo } from "@/types/acuerdos";
import { cn } from "@/lib/utils";
import {
  prepareOptimistic,
  prependListItem,
  removeListItem,
  restoreQueries,
  updateItemQuery,
  updateListItem,
} from "@/lib/optimisticUpdate";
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

const ACUERDOS_QUERY_KEY = ["acuerdos"];

interface AcuerdoFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  defaultValues?: Partial<AcuerdoFormValues>;
  editId?: string;
}

export function AcuerdoForm({
  open,
  onOpenChange,
  onSuccess,
  defaultValues,
  editId,
}: AcuerdoFormProps) {
  const [profiles, setProfiles] = useState<{ id: string; full_name: string | null }[]>([]);
  const queryClient = useQueryClient();

  const form = useForm<AcuerdoFormValues>({
    resolver: zodResolver(acuerdoSchema),
    defaultValues: {
      titulo: "",
      descripcion: "",
      responsable_principal: "",
      area: "",
      prioridad: "media",
      origen: "otro",
      fecha_compromiso: "",
      observaciones: "",
      proyecto: "",
      unidad_negocio_id: "",
      participantes: [],
      ...defaultValues,
    },
  });

  useEffect(() => {
    acuerdoService.fetchProfiles().then(setProfiles).catch(console.error);
  }, []);

  const createMutation = useMutation({
    mutationFn: (data: AcuerdoFormValues) =>
      acuerdoService.create({ ...data, titulo: data.titulo ?? "", origen: data.origen }),
    onMutate: async (data) => {
      const snapshot = await prepareOptimistic(queryClient, ACUERDOS_QUERY_KEY);
      const tempId = `optimistic-${Date.now()}`;
      const now = new Date().toISOString();

      prependListItem<Acuerdo>(queryClient, ACUERDOS_QUERY_KEY, {
        id: tempId,
        folio: "—",
        titulo: data.titulo,
        descripcion: data.descripcion ?? null,
        responsable_principal: data.responsable_principal ?? null,
        guest_responsable: data.guest_responsable ?? null,
        area: data.area ?? null,
        prioridad: data.prioridad,
        origen: data.origen,
        origen_id: null,
        estado: "pendiente",
        porcentaje_avance: 0,
        fecha_creacion: now,
        fecha_compromiso: data.fecha_compromiso ?? null,
        fecha_completado: null,
        observaciones: data.observaciones ?? null,
        proyecto: data.proyecto ?? null,
        unidad_negocio_id: data.unidad_negocio_id ?? null,
        created_by: "",
        created_at: now,
        updated_at: now,
      });

      return { snapshot, tempId };
    },
    onError: (error: any, _data, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al crear: " + error.message);
    },
    onSuccess: (created: any, _data, context) => {
      if (context?.tempId) {
        removeListItem<Acuerdo>(queryClient, ACUERDOS_QUERY_KEY, context.tempId);
        if (created?.id) prependListItem<Acuerdo>(queryClient, ACUERDOS_QUERY_KEY, created);
      }
      queryClient.invalidateQueries({ queryKey: ACUERDOS_QUERY_KEY });
      toast.success("Acuerdo creado exitosamente");
      form.reset();
      onOpenChange(false);
      onSuccess?.();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ACUERDOS_QUERY_KEY });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (data: AcuerdoFormValues) =>
      acuerdoService.update(editId!, { ...data, titulo: data.titulo ?? "" }),
    onMutate: async (data) => {
      const snapshot = await prepareOptimistic(queryClient, ACUERDOS_QUERY_KEY);
      const patch = {
        titulo: data.titulo,
        descripcion: data.descripcion ?? null,
        responsable_principal: data.responsable_principal ?? null,
        guest_responsable: data.guest_responsable ?? null,
        area: data.area ?? null,
        prioridad: data.prioridad,
        origen: data.origen,
        fecha_compromiso: data.fecha_compromiso ?? null,
        observaciones: data.observaciones ?? null,
        proyecto: data.proyecto ?? null,
        unidad_negocio_id: data.unidad_negocio_id ?? null,
      };

      if (editId) {
        updateItemQuery<Acuerdo>(queryClient, ["acuerdo", editId], patch);
        updateListItem<Acuerdo>(queryClient, ACUERDOS_QUERY_KEY, editId, patch);
      }

      return { snapshot };
    },
    onError: (error: any, _data, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al actualizar: " + error.message);
    },
    onSuccess: () => {
      if (editId) queryClient.invalidateQueries({ queryKey: ["acuerdo", editId] });
      queryClient.invalidateQueries({ queryKey: ACUERDOS_QUERY_KEY });
      toast.success("Acuerdo actualizado");
      onOpenChange(false);
      onSuccess?.();
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ACUERDOS_QUERY_KEY });
    },
  });

  const onSubmit = (data: AcuerdoFormValues) => {
    if (editId) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-2xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>
            {editId ? "Editar acuerdo" : "Nuevo acuerdo"}
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            {editId
              ? "Actualiza los datos y el seguimiento del compromiso."
              : "Registra el compromiso, responsable y fecha límite."}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-h-0 flex-1 flex-col">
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
                        placeholder="Título del acuerdo"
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
                        value={field.value || ""}
                        placeholder="Descripción del acuerdo"
                        className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="responsable_principal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Responsable</FormLabel>
                    <Select
                      onValueChange={(v) => {
                        field.onChange(v === "__guest__" ? null : v);
                        if (v !== "__guest__") form.setValue("guest_responsable", null);
                      }}
                      value={
                        field.value || form.watch("guest_responsable")
                          ? "__guest__"
                          : field.value || ""
                      }
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        {profiles.map((p) => (
                          <SelectItem key={p.id} value={p.id} className={GESTION_SELECT_ITEM}>
                            {p.full_name || "Sin nombre"}
                          </SelectItem>
                        ))}
                        <SelectItem value="__guest__" className={GESTION_SELECT_ITEM}>
                          + Invitado (sin cuenta)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    {form.watch("guest_responsable") || field.value === "__guest__" ? (
                      <FormField
                        control={form.control}
                        name="guest_responsable"
                        render={({ field: gf }) => (
                          <FormItem className="mt-2">
                            <FormControl>
                              <Input
                                {...gf}
                                value={gf.value || ""}
                                onChange={(e) => gf.onChange(e.target.value || null)}
                                placeholder="Nombre del invitado"
                                className={GESTION_INPUT}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ) : null}
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="area"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Área</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value || ""}
                        placeholder="Ej: Sistemas, RH, etc."
                        className={GESTION_INPUT}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="prioridad"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Prioridad</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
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
                        <SelectItem value="critica" className={GESTION_SELECT_ITEM}>
                          Crítica
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="origen"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Origen</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        <SelectItem value="minuta" className={GESTION_SELECT_ITEM}>
                          Minuta
                        </SelectItem>
                        <SelectItem value="proyecto" className={GESTION_SELECT_ITEM}>
                          Proyecto
                        </SelectItem>
                        <SelectItem value="direccion" className={GESTION_SELECT_ITEM}>
                          Dirección
                        </SelectItem>
                        <SelectItem value="proveedor" className={GESTION_SELECT_ITEM}>
                          Proveedor
                        </SelectItem>
                        <SelectItem value="help_desk" className={GESTION_SELECT_ITEM}>
                          Help Desk
                        </SelectItem>
                        <SelectItem value="compra" className={GESTION_SELECT_ITEM}>
                          Compra
                        </SelectItem>
                        <SelectItem value="otro" className={GESTION_SELECT_ITEM}>
                          Otro
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="fecha_compromiso"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Fecha compromiso</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        {...field}
                        value={field.value || ""}
                        className={cn(GESTION_INPUT, "tabular-nums")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="proyecto"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Proyecto</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value || ""}
                        placeholder="Nombre del proyecto"
                        className={GESTION_INPUT}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="observaciones"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel className={GESTION_LABEL}>Observaciones</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value || ""}
                        placeholder="Observaciones adicionales"
                        className={cn(GESTION_TEXTAREA, "min-h-[64px]")}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                className={GESTION_BUTTON_OUTLINE}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isPending}
                className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
              >
                {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {editId ? "Actualizar" : "Crear Acuerdo"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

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
import {
  prepareOptimistic,
  prependListItem,
  removeListItem,
  restoreQueries,
  updateItemQuery,
  updateListItem,
} from "@/lib/optimisticUpdate";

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
    mutationFn: (data: AcuerdoFormValues) => acuerdoService.create(data),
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
    mutationFn: (data: AcuerdoFormValues) => acuerdoService.update(editId!, data),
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
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editId ? "Editar Acuerdo" : "Nuevo Acuerdo"}</DialogTitle>
          <DialogDescription>
            Complete los campos para {editId ? "actualizar el" : "crear un nuevo"} acuerdo
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="titulo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título *</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Título del acuerdo" />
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
                      value={field.value || ""}
                      placeholder="Descripción del acuerdo"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="responsable_principal"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Responsable</FormLabel>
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
                        <SelectTrigger>
                          <SelectValue placeholder="Seleccionar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {profiles.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.full_name || "Sin nombre"}
                          </SelectItem>
                        ))}
                        <SelectItem value="__guest__">+ Invitado (sin cuenta)</SelectItem>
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
                    <FormLabel>Área</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value || ""}
                        placeholder="Ej: Sistemas, RH, etc."
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="prioridad"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prioridad</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="baja">Baja</SelectItem>
                        <SelectItem value="media">Media</SelectItem>
                        <SelectItem value="alta">Alta</SelectItem>
                        <SelectItem value="critica">Crítica</SelectItem>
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
                    <FormLabel>Origen</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="minuta">Minuta</SelectItem>
                        <SelectItem value="proyecto">Proyecto</SelectItem>
                        <SelectItem value="direccion">Dirección</SelectItem>
                        <SelectItem value="proveedor">Proveedor</SelectItem>
                        <SelectItem value="help_desk">Help Desk</SelectItem>
                        <SelectItem value="compra">Compra</SelectItem>
                        <SelectItem value="otro">Otro</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="fecha_compromiso"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha Compromiso</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} value={field.value || ""} />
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
                    <FormLabel>Proyecto</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value || ""}
                        placeholder="Nombre del proyecto"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="observaciones"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Observaciones</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      value={field.value || ""}
                      placeholder="Observaciones adicionales"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
                {editId ? "Actualizar" : "Crear Acuerdo"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

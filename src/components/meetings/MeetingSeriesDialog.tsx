import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { meetingSeriesSchema, type MeetingSeriesFormValues } from "@/schemas/meetingMinuteSchema";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

interface MeetingSeriesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editData?: { id: string; name: string; description?: string | null; frequency?: string | null };
}

export function MeetingSeriesDialog({ open, onOpenChange, editData }: MeetingSeriesDialogProps) {
  const queryClient = useQueryClient();
  const form = useForm<MeetingSeriesFormValues>({
    resolver: zodResolver(meetingSeriesSchema),
    defaultValues: {
      name: editData?.name || "",
      description: editData?.description || "",
      frequency: (editData?.frequency as any) || null,
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: MeetingSeriesFormValues) => {
      if (editData) {
        await meetingMinutesService.updateSeries(editData.id, values);
      } else {
        await meetingMinutesService.createSeries(values);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meeting-series"] });
      toast.success(editData ? "Serie actualizada" : "Serie creada");
      onOpenChange(false);
      form.reset();
    },
    onError: (error: any) => {
      toast.error(error.message || "Error al guardar la serie");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editData ? "Editar Serie" : "Nueva Serie de Reuniones"}</DialogTitle>
          <DialogDescription>Agrupa reuniones recurrentes bajo una misma serie.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
            className="space-y-4"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Ej: Reunión Mensual de Marketing" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Descripción</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      value={field.value || ""}
                      placeholder="Descripción opcional"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="frequency"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Frecuencia</FormLabel>
                  <Select
                    value={field.value || ""}
                    onValueChange={(v) => field.onChange(v || null)}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar frecuencia" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="semanal">Semanal</SelectItem>
                      <SelectItem value="quincenal">Quincenal</SelectItem>
                      <SelectItem value="mensual">Mensual</SelectItem>
                      <SelectItem value="bimestral">Bimestral</SelectItem>
                      <SelectItem value="trimestral">Trimestral</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Guardando..." : editData ? "Actualizar" : "Crear"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

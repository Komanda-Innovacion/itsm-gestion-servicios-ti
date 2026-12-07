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
  meetingTemplateSchema,
  type MeetingTemplateFormValues,
} from "@/schemas/meetingMinuteSchema";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

interface MeetingTemplateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editData?: {
    id: string;
    name: string;
    description?: string | null;
    default_location?: string | null;
  };
}

export function MeetingTemplateDialog({
  open,
  onOpenChange,
  editData,
}: MeetingTemplateDialogProps) {
  const queryClient = useQueryClient();
  const form = useForm<MeetingTemplateFormValues>({
    resolver: zodResolver(meetingTemplateSchema),
    defaultValues: {
      name: editData?.name || "",
      description: editData?.description || "",
      default_location: editData?.default_location || "",
      default_agenda: [],
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: MeetingTemplateFormValues) => {
      if (editData) {
        await meetingMinutesService.updateTemplate(editData.id, values);
      } else {
        await meetingMinutesService.createTemplate(values);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meeting-templates"] });
      toast.success(editData ? "Plantilla actualizada" : "Plantilla creada");
      onOpenChange(false);
      form.reset();
    },
    onError: (error: any) => {
      toast.error(error.message || "Error al guardar la plantilla");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editData ? "Editar Plantilla" : "Nueva Plantilla de Reunión"}</DialogTitle>
          <DialogDescription>Define una plantilla para reuniones recurrentes.</DialogDescription>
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
                    <Input {...field} placeholder="Ej: Reunión Semanal de Seguimiento" />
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
              name="default_location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Ubicación por defecto</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      value={field.value || ""}
                      placeholder="Ej: Sala de Juntas / Zoom"
                    />
                  </FormControl>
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

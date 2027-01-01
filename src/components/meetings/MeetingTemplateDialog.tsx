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
} from "@/components/gestion/gestionStyles";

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
      const payload = { ...values, name: values.name ?? "" };
      if (editData) {
        await meetingMinutesService.updateTemplate(editData.id, payload);
      } else {
        await meetingMinutesService.createTemplate(payload);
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
      <DialogContent className={GESTION_DIALOG_CONTENT}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>
            {editData ? "Editar plantilla" : "Nueva plantilla de reunión"}
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Define una plantilla reutilizable para reuniones recurrentes.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className={GESTION_DIALOG_BODY}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Nombre</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Ej: Reunión semanal de seguimiento"
                        className={GESTION_INPUT}
                      />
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
                    <FormLabel className={GESTION_LABEL}>Descripción</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value || ""}
                        placeholder="Descripción opcional"
                        className={GESTION_INPUT}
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
                    <FormLabel className={GESTION_LABEL}>Ubicación por defecto</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value || ""}
                        placeholder="Ej: Sala de juntas / Zoom"
                        className={GESTION_INPUT}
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
                disabled={mutation.isPending}
                className={GESTION_BUTTON_PRIMARY}
              >
                {mutation.isPending ? "Guardando..." : editData ? "Actualizar" : "Crear"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

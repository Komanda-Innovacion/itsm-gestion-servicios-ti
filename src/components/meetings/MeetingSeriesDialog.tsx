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
} from "@/components/gestion/gestionStyles";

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
      const payload = { ...values, name: values.name ?? "" };
      if (editData) {
        await meetingMinutesService.updateSeries(editData.id, payload);
      } else {
        await meetingMinutesService.createSeries(payload);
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
      <DialogContent className={GESTION_DIALOG_CONTENT}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>
            {editData ? "Editar serie" : "Nueva serie de reuniones"}
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Agrupa reuniones recurrentes bajo una misma serie.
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
                        placeholder="Ej: Reunión mensual de marketing"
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
                name="frequency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Frecuencia</FormLabel>
                    <Select
                      value={field.value || ""}
                      onValueChange={(v) => field.onChange(v || null)}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue placeholder="Seleccionar frecuencia" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        <SelectItem value="semanal" className={GESTION_SELECT_ITEM}>
                          Semanal
                        </SelectItem>
                        <SelectItem value="quincenal" className={GESTION_SELECT_ITEM}>
                          Quincenal
                        </SelectItem>
                        <SelectItem value="mensual" className={GESTION_SELECT_ITEM}>
                          Mensual
                        </SelectItem>
                        <SelectItem value="bimestral" className={GESTION_SELECT_ITEM}>
                          Bimestral
                        </SelectItem>
                        <SelectItem value="trimestral" className={GESTION_SELECT_ITEM}>
                          Trimestral
                        </SelectItem>
                      </SelectContent>
                    </Select>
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

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { issueSchema, type IssueFormValues } from "@/schemas/eosSchema";
import { eosIssueService } from "@/services/eosIssueService";
import { listarPerfilesEos } from "@/services/eosCommon";
import {
  ESTADOS_ISSUE,
  ETIQUETAS_ESTADO_ISSUE,
  ETIQUETAS_PRIORIDAD_ISSUE,
  PRIORIDADES_ISSUE,
  formatearFechaISO,
} from "@/lib/eos";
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

interface IssueDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  valoresIniciales?: Partial<IssueFormValues>;
  onCreado?: (id: string) => void;
}

export function IssueDialog({
  open,
  onOpenChange,
  valoresIniciales,
  onCreado,
}: IssueDialogProps) {
  const queryClient = useQueryClient();
  const { data: perfiles = [] } = useQuery({
    queryKey: ["eos-perfiles"],
    queryFn: listarPerfilesEos,
  });

  const form = useForm<IssueFormValues>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      titulo: "",
      descripcion: "",
      prioridad: "media",
      estado: "abierto",
      owner_id: null,
      fecha_identificacion: "",
      metrica_id: null,
    },
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      titulo: "",
      descripcion: "",
      prioridad: "media",
      estado: "abierto",
      owner_id: null,
      fecha_identificacion: formatearFechaISO(new Date()),
      metrica_id: null,
      ...valoresIniciales,
    });
  }, [open, valoresIniciales, form]);

  const mutation = useMutation({
    mutationFn: (valores: IssueFormValues) => eosIssueService.crearIssue(valores),
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["eos-issues"] });
      toast.success("Issue creado correctamente");
      onOpenChange(false);
      onCreado?.(id);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo crear el Issue: ${err.message}`);
    },
  });

  const onSubmit = form.handleSubmit(async (valores) => {
    try {
      await mutation.mutateAsync(valores);
    } catch {
      // El error se notifica desde la mutación.
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-2xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>Crear Issue</DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Registra el problema en la lista de Issues para su análisis y resolución.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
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
                        disabled={mutation.isPending}
                        placeholder="Título del Issue"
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
                        disabled={mutation.isPending}
                        rows={3}
                        placeholder="Contexto, impacto y datos relevantes"
                        className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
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
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={mutation.isPending}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        {PRIORIDADES_ISSUE.map((prioridad) => (
                          <SelectItem
                            key={prioridad}
                            value={prioridad}
                            className={GESTION_SELECT_ITEM}
                          >
                            {ETIQUETAS_PRIORIDAD_ISSUE[prioridad]}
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
                name="estado"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Estado</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={mutation.isPending}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        {ESTADOS_ISSUE.map((estado) => (
                          <SelectItem key={estado} value={estado} className={GESTION_SELECT_ITEM}>
                            {ETIQUETAS_ESTADO_ISSUE[estado]}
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
                name="owner_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Responsable</FormLabel>
                    <Select
                      value={field.value || "__sin_asignar__"}
                      onValueChange={(valor) =>
                        field.onChange(valor === "__sin_asignar__" ? null : valor)
                      }
                      disabled={mutation.isPending}
                    >
                      <FormControl>
                        <SelectTrigger className={GESTION_SELECT_TRIGGER}>
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className={GESTION_SELECT_CONTENT}>
                        <SelectItem value="__sin_asignar__" className={GESTION_SELECT_ITEM}>
                          Sin asignar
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
                name="fecha_identificacion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Fecha de identificación</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        {...field}
                        value={field.value ?? ""}
                        disabled={mutation.isPending}
                        className={cn(GESTION_INPUT, "tabular-nums")}
                      />
                    </FormControl>
                    <FormMessage />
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
                disabled={mutation.isPending}
                className={GESTION_BUTTON_OUTLINE}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={mutation.isPending}
                className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
              >
                {mutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Crear Issue
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

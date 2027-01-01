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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { issueEdicionSchema, type IssueEdicionFormValues } from "@/schemas/eosSchema";
import type { ActualizarIssueInput } from "@/services/eosService";
import type { EosPerfil, EosIssue } from "@/types/eos";
import { ETIQUETAS_PRIORIDAD_ISSUE, PRIORIDADES_ISSUE } from "@/lib/eos";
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

interface IssueEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  issue: EosIssue | null;
  perfiles: EosPerfil[];
  guardando?: boolean;
  onSubmit: (valores: ActualizarIssueInput) => Promise<void> | void;
}

export function IssueEditDialog({
  open,
  onOpenChange,
  issue,
  perfiles,
  guardando = false,
  onSubmit,
}: IssueEditDialogProps) {
  const form = useForm<IssueEdicionFormValues>({
    resolver: zodResolver(issueEdicionSchema),
    defaultValues: {
      titulo: "",
      descripcion: "",
      prioridad: "media",
      owner_id: null,
    },
  });

  useEffect(() => {
    if (!open || !issue) return;
    form.reset({
      titulo: issue.titulo,
      descripcion: issue.descripcion ?? "",
      prioridad: issue.prioridad,
      owner_id: issue.owner_id ?? null,
    });
  }, [open, issue, form]);

  const handleSubmit = form.handleSubmit(async (valores) => {
    try {
      await onSubmit({
        titulo: valores.titulo,
        descripcion: valores.descripcion ?? null,
        prioridad: valores.prioridad,
        owner_id: valores.owner_id ?? null,
      });
    } catch {
      // El error se notifica desde la mutación.
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-2xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>Editar Issue</DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Actualiza título, descripción, prioridad y responsable del Issue.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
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
                        disabled={guardando}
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
                      disabled={guardando}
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
                name="owner_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className={GESTION_LABEL}>Responsable</FormLabel>
                    <Select
                      value={field.value || "__sin_asignar__"}
                      onValueChange={(valor) =>
                        field.onChange(valor === "__sin_asignar__" ? null : valor)
                      }
                      disabled={guardando}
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
                Guardar cambios
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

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
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar Issue</DialogTitle>
          <DialogDescription>
            Actualiza título, descripción, prioridad y responsable del Issue.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={handleSubmit} className="space-y-4">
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
                      placeholder="Título del Issue"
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
                      rows={4}
                      placeholder="Contexto, impacto y datos relevantes"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="prioridad"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Prioridad</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {PRIORIDADES_ISSUE.map((prioridad) => (
                          <SelectItem key={prioridad} value={prioridad}>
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
                    <FormLabel>Responsable</FormLabel>
                    <Select
                      value={field.value || "__sin_asignar__"}
                      onValueChange={(valor) =>
                        field.onChange(valor === "__sin_asignar__" ? null : valor)
                      }
                      disabled={guardando}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Sin asignar" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="__sin_asignar__">Sin asignar</SelectItem>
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
            </div>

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
                Guardar cambios
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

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
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Crear Issue</DialogTitle>
          <DialogDescription>
            Registra el problema en la lista de Issues para su análisis y resolución.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={onSubmit} className="space-y-4">
            <FormField
              control={form.control}
              name="titulo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Título *</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      disabled={mutation.isPending}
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
                      disabled={mutation.isPending}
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
                      disabled={mutation.isPending}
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
                name="estado"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Estado</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={mutation.isPending}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {ESTADOS_ISSUE.map((estado) => (
                          <SelectItem key={estado} value={estado}>
                            {ETIQUETAS_ESTADO_ISSUE[estado]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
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
                      disabled={mutation.isPending}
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

              <FormField
                control={form.control}
                name="fecha_identificacion"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Fecha de identificación</FormLabel>
                    <FormControl>
                      <Input
                        type="date"
                        {...field}
                        value={field.value ?? ""}
                        disabled={mutation.isPending}
                      />
                    </FormControl>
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
                disabled={mutation.isPending}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Crear Issue
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

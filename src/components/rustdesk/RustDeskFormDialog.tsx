import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { updateRustDeskInfo } from "@/services/rustdeskService";
import type { ComputerAsset } from "@/services/rustdeskService";

const formSchema = z.object({
  rustdesk_installed: z.boolean(),
  rustdesk_id: z.string().optional(),
  rustdesk_password: z.string().optional(),
  hostname: z.string().optional(),
  ip_address: z.string().optional(),
  operating_system: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface RustDeskFormDialogProps {
  computer: ComputerAsset | null;
  open: boolean;
  onClose: () => void;
}

const RustDeskFormDialog = ({ computer, open, onClose }: RustDeskFormDialogProps) => {
  const queryClient = useQueryClient();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      rustdesk_installed: computer?.rustdesk_installed || false,
      rustdesk_id: computer?.rustdesk_id || "",
      rustdesk_password: computer?.rustdesk_password || "",
      hostname: computer?.hostname || "",
      ip_address: computer?.ip_address || "",
      operating_system: computer?.operating_system || "",
    },
  });

  const watchedInstalled = form.watch("rustdesk_installed");

  const onSubmit = async (data: FormValues) => {
    if (!computer) return;

    try {
      await updateRustDeskInfo(computer.id, {
        rustdesk_installed: data.rustdesk_installed,
        rustdesk_id: data.rustdesk_id || null,
        rustdesk_password: data.rustdesk_password || null,
        hostname: data.hostname || null,
        ip_address: data.ip_address || null,
        operating_system: data.operating_system || null,
      });
      toast.success("Información de RustDesk actualizada");
      queryClient.invalidateQueries({ queryKey: ["computers"] });
      onClose();
    } catch (error: any) {
      toast.error(`Error al actualizar: ${error.message}`);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Configuración de RustDesk</DialogTitle>
          <DialogDescription>
            {computer?.description} ({computer?.brand} {computer?.model})
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="rustdesk_installed"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel className="text-sm font-medium">RustDesk instalado</FormLabel>
                    <p className="text-xs text-muted-foreground">
                      Marca si este equipo tiene RustDesk
                    </p>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />

            {watchedInstalled && (
              <>
                <FormField
                  control={form.control}
                  name="rustdesk_id"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>ID de RustDesk</FormLabel>
                      <FormControl>
                        <Input placeholder="Ej: 123456789" className="font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="rustdesk_password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contraseña</FormLabel>
                      <FormControl>
                        <Input placeholder="Contraseña de conexión" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="hostname"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Hostname</FormLabel>
                    <FormControl>
                      <Input placeholder="hostname" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="ip_address"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Dirección IP</FormLabel>
                    <FormControl>
                      <Input placeholder="192.168.x.x" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="operating_system"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Sistema Operativo</FormLabel>
                  <FormControl>
                    <Input placeholder="Ej: Windows 11, Ubuntu 22.04" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit">
                <Save className="mr-2 h-4 w-4" />
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};

export default RustDeskFormDialog;

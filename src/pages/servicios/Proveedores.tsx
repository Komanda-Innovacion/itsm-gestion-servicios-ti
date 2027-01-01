/**
 * Proveedores de servicios de suscripción (CRUD admin, consulta para el resto).
 *
 * Tarjetas en lugar de tabla: un proveedor son datos de contacto y un enlace
 * a su panel, no filas de una base de datos. La tarjeta también es la versión
 * móvil natural, sin duplicar layouts.
 */
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, ExternalLink, Mail, Pencil, Phone, PlusCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import {
  createProveedor,
  deleteProveedor,
  fetchProveedoresPage,
  updateProveedor,
} from "@/services/subscriptionService";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import { Card, CardContent } from "@/components/ui/card";
import { proveedorSchema, type ProveedorFormValues } from "@/schemas/subscriptionSchemas";
import type { ProveedorSuscripcion } from "@/types/subscription";
import { ActivoBadge } from "@/components/servicios/EstadoBadge";
import { ServiciosPage } from "@/components/servicios/ServiciosPage";
import { ServiciosToolbar } from "@/components/servicios/ServiciosToolbar";
import { ServiciosVacio } from "@/components/servicios/ServiciosVacio";
import {
  SERVICIOS_BUTTON_GHOST,
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_BUTTON_PRIMARY,
  SERVICIOS_DIALOG_CONTENT,
  SERVICIOS_DIALOG_DESCRIPTION,
  SERVICIOS_DIALOG_FOOTER,
  SERVICIOS_DIALOG_HEADER,
  SERVICIOS_DIALOG_TITLE,
  SERVICIOS_INPUT,
  SERVICIOS_LABEL,
  SERVICIOS_SWITCH,
  SERVICIOS_TEXTAREA,
} from "@/components/servicios/serviciosStyles";
import { cn } from "@/lib/utils";

const Proveedores: React.FC = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isAdmin } = useAuth();
  const [dialogo, setDialogo] = useState<{ abierto: boolean; proveedor?: ProveedorSuscripcion }>({
    abierto: false,
  });
  const [aEliminar, setAEliminar] = useState<ProveedorSuscripcion | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [debouncedBusqueda, setDebouncedBusqueda] = useState("");
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "proveedores_page_size",
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedBusqueda(busqueda.trim()), 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    resetPage();
  }, [debouncedBusqueda, resetPage]);

  const { data: pageResult, isLoading } = useQuery({
    queryKey: ["subscriptionProviders", { page, pageSize }],
    queryFn: () => fetchProveedoresPage({ page, pageSize }),
    staleTime: 10 * 60 * 1000,
  });

  const proveedores = pageResult?.data ?? [];
  const totalCount = pageResult?.totalCount ?? 0;
  const totalPages = pageResult?.totalPages ?? 0;

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    if (!texto) return proveedores;
    return proveedores.filter((p) =>
      [p.nombre, p.razon_social, p.contacto_nombre, p.contacto_email]
        .filter(Boolean)
        .some((valor) => String(valor).toLowerCase().includes(texto)),
    );
  }, [proveedores, busqueda]);

  const form = useForm<ProveedorFormValues>({
    resolver: zodResolver(proveedorSchema),
    defaultValues: { nombre: "", activo: true },
  });

  const doGuardar = useMutation({
    mutationFn: async (valores: ProveedorFormValues) => {
      if (dialogo.proveedor) {
        await updateProveedor(dialogo.proveedor.id, valores);
      } else {
        await createProveedor(valores);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscriptionProviders"] });
      setDialogo({ abierto: false });
      toast({ title: dialogo.proveedor ? "Proveedor actualizado" : "Proveedor registrado" });
    },
  });

  const doEliminar = useMutation({
    mutationFn: async (p: ProveedorSuscripcion) => deleteProveedor(p.id, p.nombre),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscriptionProviders"] });
      setAEliminar(null);
      toast({
        title: "Proveedor eliminado",
        description: "Las suscripciones relacionadas quedan sin proveedor.",
      });
    },
  });

  // Manejo de errores
  useEffect(() => {
    if (doGuardar.isError) {
      toast({ title: "Error al guardar", description: String(doGuardar.error), variant: "destructive" });
    }
  }, [doGuardar.isError, doGuardar.error]);

  useEffect(() => {
    if (doEliminar.isError) {
      toast({ title: "Error al eliminar", description: String(doEliminar.error), variant: "destructive" });
    }
  }, [doEliminar.isError, doEliminar.error]);

  const abrir = (proveedor?: ProveedorSuscripcion) => {
    form.reset(
      proveedor
        ? {
            nombre: proveedor.nombre,
            razon_social: proveedor.razon_social ?? "",
            contacto_nombre: proveedor.contacto_nombre ?? "",
            contacto_email: proveedor.contacto_email ?? "",
            contacto_telefono: proveedor.contacto_telefono ?? "",
            url_panel: proveedor.url_panel ?? "",
            notas: proveedor.notas ?? "",
            activo: proveedor.activo,
          }
        : { nombre: "", activo: true },
    );
    setDialogo({ abierto: true, proveedor });
  };

  return (
    <ServiciosPage
      title="Proveedores de servicios"
      description="Datos de contacto y paneles de los proveedores de suscripciones."
      actions={
        isAdmin && (
          <Button
            size="sm"
            onClick={() => abrir()}
            className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
          >
            <PlusCircle className="mr-2 h-4 w-4" aria-hidden /> Nuevo proveedor
          </Button>
        )
      }
    >
      <ServiciosToolbar
        busqueda={{
          valor: busqueda,
          onCambiar: setBusqueda,
          placeholder: "Buscar proveedor…",
          etiqueta: "Buscar proveedores",
        }}
        resultado={
          isLoading
            ? "Cargando…"
            : `${filtrados.length} ${filtrados.length === 1 ? "proveedor" : "proveedores"}`
        }
        hayFiltros={busqueda !== ""}
        onLimpiar={() => setBusqueda("")}
      />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-full rounded-xl" />
          ))}
        </div>
      ) : filtrados.length === 0 ? (
        <section className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]">
          <ServiciosVacio
            icon={Building2}
            titulo={
              busqueda ? "Ningún proveedor coincide con la búsqueda" : "Todavía no hay proveedores"
            }
            descripcion={
              busqueda
                ? "Prueba con otro nombre, razón social o correo."
                : "Registra a los proveedores para asociarlos a las suscripciones y guardar sus datos de contacto."
            }
            accion={
              busqueda ? (
                <Button
                  variant="outline"
                  size="sm"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => setBusqueda("")}
                >
                  Limpiar búsqueda
                </Button>
              ) : (
                isAdmin && (
                  <Button
                    size="sm"
                    onClick={() => abrir()}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                  >
                    Registrar proveedor
                  </Button>
                )
              )
            }
          />
        </section>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtrados.map((p) => (
            <li
              key={p.id}
              className="flex flex-col overflow-hidden rounded-xl border border-white/[0.06] bg-[#131722]"
            >
              <div className="flex-1 space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{p.nombre}</h2>
                    {p.razon_social && (
                      <p className="type-meta truncate">{p.razon_social}</p>
                    )}
                  </div>
                  <ActivoBadge activo={p.activo} />
                </div>

                <div className="space-y-1.5 text-sm">
                  {p.contacto_nombre && (
                    <p className="flex items-center gap-2 text-muted-foreground">
                      <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {p.contacto_nombre}
                    </p>
                  )}
                  {p.contacto_email && (
                    <a
                      href={`mailto:${p.contacto_email}`}
                      className="flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{p.contacto_email}</span>
                    </a>
                  )}
                  {p.contacto_telefono && (
                    <a
                      href={`tel:${p.contacto_telefono}`}
                      className="flex items-center gap-2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {p.contacto_telefono}
                    </a>
                  )}
                  {!p.contacto_nombre && !p.contacto_email && !p.contacto_telefono && (
                    <p className="text-muted-foreground">Sin datos de contacto</p>
                  )}
                </div>

                {p.notas && (
                  <p className="type-meta line-clamp-2 border-t pt-3">
                    {p.notas}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] bg-white/[0.02] px-4 py-2.5">
                {p.url_panel ? (
                  <a
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-400 hover:text-indigo-300 hover:underline"
                    href={p.url_panel}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    Abrir panel
                  </a>
                ) : (
                  <span className="text-xs text-muted-foreground">Sin panel registrado</span>
                )}
                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(SERVICIOS_BUTTON_GHOST, "h-8 w-8")}
                      onClick={() => abrir(p)}
                      aria-label={`Editar ${p.nombre}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        SERVICIOS_BUTTON_GHOST,
                        "h-8 w-8 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300",
                      )}
                      onClick={() => setAEliminar(p)}
                      aria-label={`Eliminar ${p.nombre}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialogo.abierto} onOpenChange={(v) => setDialogo({ abierto: v })}>
        <DialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-lg")}>
          <DialogHeader className={SERVICIOS_DIALOG_HEADER}>
            <DialogTitle className={SERVICIOS_DIALOG_TITLE}>{dialogo.proveedor ? "Editar proveedor" : "Nuevo proveedor"}</DialogTitle>
            <DialogDescription className={SERVICIOS_DIALOG_DESCRIPTION}>
              Los datos de contacto se muestran en la ficha del proveedor y en el catálogo de
              suscripciones.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit((v) => doGuardar.mutate(v))} className="space-y-3">
              <FormField
                name="nombre"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nombre *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="razon_social"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Razón social</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-3">
                <FormField
                  name="contacto_nombre"
                  control={form.control}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contacto</FormLabel>
                      <FormControl>
                        <Input className={SERVICIOS_INPUT} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  name="contacto_telefono"
                  control={form.control}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Teléfono</FormLabel>
                      <FormControl>
                        <Input className={SERVICIOS_INPUT} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                name="contacto_email"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Correo de contacto</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="usuario@ejemplo.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="url_panel"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>URL del panel</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} placeholder="https://…" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                name="notas"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Notas</FormLabel>
                    <FormControl>
                      <Textarea className={SERVICIOS_TEXTAREA} rows={2} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="flex items-center gap-2">
                <Switch
                  className={SERVICIOS_SWITCH}
                  checked={form.watch("activo")}
                  onCheckedChange={(v) => form.setValue("activo", v)}
                  id="proveedor-activo"
                />
                <Label htmlFor="proveedor-activo" className={SERVICIOS_LABEL}>Proveedor activo</Label>
              </div>
              <DialogFooter className={SERVICIOS_DIALOG_FOOTER}>
                <Button
                  type="button"
                  variant="outline"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  onClick={() => setDialogo({ abierto: false })}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={doGuardar.isPending}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                >
                  Guardar
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(aEliminar)} onOpenChange={(v) => !v && setAEliminar(null)}>
        <AlertDialogContent className={cn(SERVICIOS_DIALOG_CONTENT, "max-w-lg")}>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar proveedor?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará “{aEliminar?.nombre}”. Las suscripciones asociadas quedarán sin
              proveedor; no se borra ningún registro de servicio.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={SERVICIOS_BUTTON_OUTLINE}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className={cn(SERVICIOS_BUTTON_PRIMARY, "bg-rose-600 hover:bg-rose-500")}
              onClick={() => aEliminar && doEliminar.mutate(aEliminar)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ServiciosPage>
  );
};

export default Proveedores;

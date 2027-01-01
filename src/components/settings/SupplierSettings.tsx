import React, { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Edit, Trash2, Star, UserPlus, Phone, Mail } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import {
  emptySupplierDefaults,
  normalizeSupplierPayload,
  supplierContactSchema,
  supplierSchema,
  type Supplier,
  type SupplierContact,
  type SupplierContactFormValues,
  type SupplierFormValues,
} from "@/types/supplier";
import {
  createSupplierContact,
  deleteSupplierContact,
  fetchSuppliersDirectory,
  setPrincipalContact,
  updateSupplierContact,
} from "@/services/supplierService";
import { cn } from "@/lib/utils";

function SupplierFormFields({
  control,
}: {
  control: ReturnType<typeof useForm<SupplierFormValues>>["control"];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        control={control}
        name="name"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Nombre comercial *</FormLabel>
            <FormControl>
              <Input placeholder="Nombre del proveedor" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="razon_social"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Razón social</FormLabel>
            <FormControl>
              <Input placeholder="Razón social para facturación" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="rfc"
        render={({ field }) => (
          <FormItem>
            <FormLabel>RFC</FormLabel>
            <FormControl>
              <Input placeholder="ABC123456XYZ" className="uppercase" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="sitio_web"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Sitio web</FormLabel>
            <FormControl>
              <Input placeholder="https://..." {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="direccion"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Dirección</FormLabel>
            <FormControl>
              <Textarea rows={2} placeholder="Calle, número, colonia" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="ciudad"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Ciudad</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="estado"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Estado</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="codigo_postal"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Código postal</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="telefono_empresa"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Teléfono empresa</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="email_general"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Email general</FormLabel>
            <FormControl>
              <Input type="email" placeholder="contacto@empresa.com" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="contact_person"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Persona de contacto (legado)</FormLabel>
            <FormControl>
              <Input placeholder="Nombre de contacto" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="phone"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Teléfono (legado)</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Email (legado)</FormLabel>
            <FormControl>
              <Input type="email" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="address"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Dirección anterior (legado)</FormLabel>
            <FormControl>
              <Textarea rows={2} placeholder="Dirección registrada anteriormente" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="horario_atencion"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Horario de atención</FormLabel>
            <FormControl>
              <Input placeholder="Lun–Vie 9:00–18:00" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="condiciones_pago"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Condiciones de pago</FormLabel>
            <FormControl>
              <Input placeholder="Crédito 30 días" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="notas_soporte"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Soporte / garantías / notas</FormLabel>
            <FormControl>
              <Textarea rows={2} placeholder="SLA, garantías, pólizas..." {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="activo"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 sm:col-span-2">
            <div className="space-y-0.5">
              <FormLabel>Proveedor activo</FormLabel>
              <p className="type-meta">
                Desactivar equivale a baja lógica (conserva historial de compras).
              </p>
            </div>
            <FormControl>
              <Switch
                checked={field.value}
                className="data-[state=checked]:bg-indigo-600"
                onCheckedChange={field.onChange}
              />
            </FormControl>
          </FormItem>
        )}
      />
    </div>
  );
}

function ContactFormFields({
  control,
}: {
  control: ReturnType<typeof useForm<SupplierContactFormValues>>["control"];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        control={control}
        name="nombre"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Nombre *</FormLabel>
            <FormControl>
              <Input placeholder="Nombre del contacto" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="puesto"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Puesto / cargo</FormLabel>
            <FormControl>
              <Input placeholder="Ventas, Soporte..." {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Email</FormLabel>
            <FormControl>
              <Input type="email" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="telefono"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Teléfono</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="extension"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Extensión</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="notas"
        render={({ field }) => (
          <FormItem className="sm:col-span-2">
            <FormLabel>Notas</FormLabel>
            <FormControl>
              <Textarea rows={2} {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="es_principal"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 sm:col-span-2">
            <div className="space-y-0.5">
              <FormLabel>Contacto principal</FormLabel>
              <p className="type-meta">
                Solo puede haber un principal por proveedor.
              </p>
            </div>
            <FormControl>
              <Switch
                checked={field.value}
                className="data-[state=checked]:bg-indigo-600"
                onCheckedChange={field.onChange}
              />
            </FormControl>
          </FormItem>
        )}
      />
    </div>
  );
}

export const SupplierSettings: React.FC = () => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [supplierDialogOpen, setSupplierDialogOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [contactSupplier, setContactSupplier] = useState<Supplier | null>(null);
  const [editingContact, setEditingContact] = useState<SupplierContact | null>(null);

  const { data: suppliers = [], isLoading } = useQuery({
    queryKey: ["suppliers-directory"],
    queryFn: () => fetchSuppliersDirectory({}),
  });

  const supplierForm = useForm<SupplierFormValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: emptySupplierDefaults,
  });

  const contactForm = useForm<SupplierContactFormValues>({
    resolver: zodResolver(supplierContactSchema),
    defaultValues: {
      nombre: "",
      puesto: "",
      email: "",
      telefono: "",
      extension: "",
      es_principal: false,
      notas: "",
    },
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["suppliers-directory"] });
    queryClient.invalidateQueries({ queryKey: ["suppliers"] });
  };

  const saveSupplierMutation = useMutation({
    mutationFn: async (data: SupplierFormValues) => {
      const payload = normalizeSupplierPayload(data);
      if (editingSupplier) {
        const { error } = await supabase
          .from("suppliers")
          .update(payload)
          .eq("id", editingSupplier.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("suppliers").insert([payload]);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      invalidate();
      toast({ description: editingSupplier ? "Proveedor actualizado." : "Proveedor creado." });
      setSupplierDialogOpen(false);
      setEditingSupplier(null);
      supplierForm.reset(emptySupplierDefaults);
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const toggleActivoMutation = useMutation({
    mutationFn: async (s: Supplier) => {
      const { error } = await supabase
        .from("suppliers")
        .update({ activo: !s.activo })
        .eq("id", s.id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ description: "Estado del proveedor actualizado." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const deleteSupplierMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("suppliers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast({ description: "Proveedor eliminado." });
    },
    onError: (e: Error) =>
      toast({
        variant: "destructive",
        description: `No se pudo eliminar (puede tener compras asociadas). Use desactivar. ${e.message}`,
      }),
  });

  const saveContactMutation = useMutation({
    mutationFn: async (data: SupplierContactFormValues) => {
      const trim = (v?: string) => ((v ?? "").trim() === "" ? null : (v ?? "").trim());
      if (editingContact) {
        return updateSupplierContact(editingContact.id, {
          nombre: data.nombre.trim(),
          puesto: trim(data.puesto),
          email: trim(data.email),
          telefono: trim(data.telefono),
          extension: trim(data.extension),
          es_principal: data.es_principal,
          notas: trim(data.notas),
        });
      }
      if (!contactSupplier) throw new Error("Seleccione un proveedor");
      return createSupplierContact(contactSupplier.id, {
        nombre: data.nombre.trim(),
        puesto: trim(data.puesto),
        email: trim(data.email),
        telefono: trim(data.telefono),
        extension: trim(data.extension),
        es_principal: data.es_principal,
        notas: trim(data.notas),
      });
    },
    onSuccess: () => {
      invalidate();
      toast({ description: editingContact ? "Contacto actualizado." : "Contacto registrado." });
      setContactSupplier(null);
      setEditingContact(null);
      contactForm.reset({
        nombre: "",
        puesto: "",
        email: "",
        telefono: "",
        extension: "",
        es_principal: false,
        notas: "",
      });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const deleteContactMutation = useMutation({
    mutationFn: (id: string) => deleteSupplierContact(id),
    onSuccess: () => {
      invalidate();
      toast({ description: "Contacto eliminado." });
    },
    onError: (e: Error) => toast({ variant: "destructive", description: `Error: ${e.message}` }),
  });

  const openNew = () => {
    setEditingSupplier(null);
    supplierForm.reset(emptySupplierDefaults);
    setSupplierDialogOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditingSupplier(s);
    supplierForm.reset({
      name: s.name,
      contact_person: s.contact_person ?? "",
      phone: s.phone ?? "",
      email: s.email ?? "",
      address: s.address ?? "",
      rfc: s.rfc ?? "",
      razon_social: s.razon_social ?? "",
      direccion: s.direccion ?? "",
      ciudad: s.ciudad ?? "",
      estado: s.estado ?? "",
      codigo_postal: s.codigo_postal ?? "",
      telefono_empresa: s.telefono_empresa ?? "",
      email_general: s.email_general ?? "",
      horario_atencion: s.horario_atencion ?? "",
      condiciones_pago: s.condiciones_pago ?? "",
      notas_soporte: s.notas_soporte ?? "",
      sitio_web: s.sitio_web ?? "",
      activo: s.activo,
    });
    setSupplierDialogOpen(true);
  };

  const openNewContact = (s: Supplier) => {
    setEditingContact(null);
    setContactSupplier(s);
    contactForm.reset({
      nombre: "",
      puesto: "",
      email: "",
      telefono: "",
      extension: "",
      es_principal: (s.contacts?.length ?? 0) === 0,
      notas: "",
    });
  };

  const openEditContact = (s: Supplier, c: SupplierContact) => {
    setContactSupplier(s);
    setEditingContact(c);
    contactForm.reset({
      nombre: c.nombre,
      puesto: c.puesto ?? "",
      email: c.email ?? "",
      telefono: c.telefono ?? "",
      extension: c.extension ?? "",
      es_principal: c.es_principal,
      notas: c.notas ?? "",
    });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <div className="space-y-1">
          <CardTitle className="text-lg">Proveedores y contactos</CardTitle>
          <CardDescription>
            Gestiona datos fiscales, domicilios y las personas de contacto de cada proveedor.
          </CardDescription>
        </div>
        <Dialog open={supplierDialogOpen} onOpenChange={setSupplierDialogOpen}>
          <DialogTrigger asChild>
            <Button
              size="sm"
              className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-500"
              onClick={openNew}
            >
              <Plus className="h-4 w-4" />
              Nuevo
            </Button>
          </DialogTrigger>
          <DialogContent className="ki-portal max-h-[90vh] overflow-y-auto rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60 sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{editingSupplier ? "Editar proveedor" : "Nuevo proveedor"}</DialogTitle>
              <DialogDescription>Datos corporativos y fiscales del proveedor.</DialogDescription>
            </DialogHeader>
            <Form {...supplierForm}>
              <form
                onSubmit={supplierForm.handleSubmit((d) => saveSupplierMutation.mutate(d))}
                className="space-y-4"
              >
                <SupplierFormFields control={supplierForm.control} />
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Cancelar
                    </Button>
                  </DialogClose>
                  <Button
                    type="submit"
                    className="bg-indigo-600 text-white hover:bg-indigo-500"
                    disabled={saveSupplierMutation.isPending}
                  >
                    {saveSupplierMutation.isPending
                      ? "Guardando..."
                      : editingSupplier
                        ? "Guardar"
                        : "Crear"}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : suppliers.length === 0 ? (
          <p className="type-meta py-8 text-center">
            No hay proveedores registrados
          </p>
        ) : (
          <Accordion type="single" collapsible className="w-full">
            {suppliers.map((s) => (
              <AccordionItem key={s.id} value={s.id} className="rounded-lg border px-4">
                <AccordionTrigger className="hover:no-underline">
                  <div className="flex w-full flex-wrap items-center gap-2 text-left">
                    <span className="font-medium">{s.name}</span>
                    <Badge
                      variant="outline"
                      className={
                        s.activo
                          ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-300"
                          : "border-white/10 bg-white/[0.04] text-slate-400"
                      }
                    >
                      {s.activo ? "Activo" : "Inactivo"}
                    </Badge>
                    {s.rfc && <Badge variant="outline">{s.rfc}</Badge>}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {s.contacts?.length ?? 0} contacto{(s.contacts?.length ?? 0) === 1 ? "" : "s"}
                      {s.principalContact ? ` · ${s.principalContact.nombre}` : ""}
                    </span>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <span className="text-muted-foreground">RFC:</span> {s.rfc ?? "—"}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Razón social:</span>{" "}
                      {s.razon_social ?? "—"}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Contacto (legado):</span>{" "}
                      {s.contact_person ?? "—"}
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-muted-foreground">Dirección:</span>{" "}
                      {[s.direccion ?? s.address, s.ciudad, s.estado, s.codigo_postal]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                      {s.telefono_empresa ?? s.phone ?? "—"}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                      {s.email_general ?? s.email ?? "—"}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Horario:</span>{" "}
                      {s.horario_atencion ?? "—"}
                    </div>
                    <div>
                      <span className="text-muted-foreground">Pago:</span>{" "}
                      {s.condiciones_pago ?? "—"}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => openEdit(s)}>
                      <Edit className="mr-1 h-3.5 w-3.5" />
                      Editar datos
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleActivoMutation.mutate(s)}
                    >
                      {s.activo ? "Desactivar" : "Reactivar"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(s)}
                    >
                      <Trash2 className="mr-1 h-3.5 w-3.5" />
                      Eliminar
                    </Button>
                    <Button size="sm" className="ml-auto gap-1" onClick={() => openNewContact(s)}>
                      <UserPlus className="h-3.5 w-3.5" />
                      Agregar contacto
                    </Button>
                  </div>
                  <Separator className="my-3" />
                  {(s.contacts?.length ?? 0) === 0 ? (
                    <p className="type-meta">
                      Sin contactos registrados. Agregue al menos uno.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Nombre</TableHead>
                          <TableHead>Puesto</TableHead>
                          <TableHead>Email / Teléfono</TableHead>
                          <TableHead className="w-[140px] text-right">Acciones</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {s.contacts.map((c) => (
                          <TableRow key={c.id}>
                            <TableCell className="font-medium">
                              <span className="flex items-center gap-1.5">
                                {c.nombre}
                                {c.es_principal && (
                                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                )}
                              </span>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {c.puesto ?? "—"}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {[c.email, [c.telefono, c.extension].filter(Boolean).join(" ext. ")]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                {!c.es_principal && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setPrincipalContact(c.id, s.id).then(invalidate)}
                                    title="Marcar principal"
                                  >
                                    <Star className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openEditContact(s, c)}
                                >
                                  <Edit className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className={cn("text-destructive hover:text-destructive")}
                                  onClick={() => deleteContactMutation.mutate(c.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </CardContent>

      {/* Dialog contacto */}
      <Dialog
        open={!!contactSupplier}
        onOpenChange={(o) => {
          if (!o) {
            setContactSupplier(null);
            setEditingContact(null);
          }
        }}
      >
        <DialogContent className="ki-portal max-h-[90vh] overflow-y-auto rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60 sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingContact ? "Editar contacto" : "Nuevo contacto"} — {contactSupplier?.name}
            </DialogTitle>
            <DialogDescription>Persona de contacto del proveedor.</DialogDescription>
          </DialogHeader>
          <Form {...contactForm}>
            <form
              onSubmit={contactForm.handleSubmit((d) => saveContactMutation.mutate(d))}
              className="space-y-4"
            >
              <ContactFormFields control={contactForm.control} />
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    Cancelar
                  </Button>
                </DialogClose>
                <Button
                  type="submit"
                  className="bg-indigo-600 text-white hover:bg-indigo-500"
                  disabled={saveContactMutation.isPending}
                >
                  {saveContactMutation.isPending ? "Guardando..." : "Guardar"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Confirmar eliminación física */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(o) => {
          if (!o) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60">
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar proveedor</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará “{deleteTarget?.name}” y todos sus contactos. Si tiene compras asociadas
              fallará; en ese caso use Desactivar (baja lógica). ¿Continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteTarget && deleteSupplierMutation.mutate(deleteTarget.id)}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
};

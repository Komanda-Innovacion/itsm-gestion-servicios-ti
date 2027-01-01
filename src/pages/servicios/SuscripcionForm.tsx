/**
 * Formulario de alta/edición de suscripción (react-hook-form + zod).
 *
 * Tres bloques (identidad, contrato, dinero) y una barra de acciones fija que
 * evita tener que bajar hasta el final del formulario para guardar. El bloque
 * financiero calcula en vivo el total con impuestos y el gasto mensual
 * equivalente, que es la cifra con la que se comparan los servicios.
 */
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
  createSuscripcion,
  fetchCategorias,
  fetchProveedores,
  fetchSuscripcion,
  updateSuscripcion,
} from "@/services/subscriptionService";
import { suscripcionSchema, type SuscripcionFormValues } from "@/schemas/subscriptionSchemas";
import { DatePickerField } from "@/components/servicios/PagosRenovarDialogs";
import {
  ETIQUETAS_PERIODICIDAD,
  type Periodicidad,
} from "@/types/subscription";
import { formatearMoneda, gastoMensualEquivalente } from "@/services/subscriptionLogic";
import { ServiciosPage, ServiciosCard } from "@/components/servicios/ServiciosPage";
import {
  SERVICIOS_BUTTON_OUTLINE,
  SERVICIOS_INPUT,
  SERVICIOS_LABEL,
  SERVICIOS_SELECT_CONTENT,
  SERVICIOS_SELECT_ITEM,
  SERVICIOS_SELECT_TRIGGER,
  SERVICIOS_SWITCH,
  SERVICIOS_TEXTAREA,
} from "@/components/servicios/serviciosStyles";

const Monedas = ["MXN", "USD", "EUR"] as const;

const SuscripcionForm: React.FC = () => {
  const { id } = useParams();
  const esEdicion = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const [enviando, setEnviando] = useState(false);

  const { data: categorias } = useQuery({
    queryKey: ["subscriptionCategories", "active"],
    queryFn: () => fetchCategorias(true),
    staleTime: 0,
  });
  const { data: proveedores } = useQuery({
    queryKey: ["subscriptionProviders"],
    queryFn: () => fetchProveedores(true),
    staleTime: 10 * 60 * 1000,
  });
  const { data: responsables } = useQuery({
    queryKey: ["profilesResponsables"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, username")
        .order("full_name");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 10 * 60 * 1000,
  });
  const { data: unidades } = useQuery({
    queryKey: ["businessUnits"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("business_units")
        .select("id, name")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
    staleTime: 10 * 60 * 1000,
  });

  const { data: suscripcion } = useQuery({
    queryKey: ["subscription", id],
    queryFn: () => fetchSuscripcion(id as string),
    enabled: esEdicion,
    staleTime: 5 * 60 * 1000,
  });

  const form = useForm<SuscripcionFormValues>({
    resolver: zodResolver(suscripcionSchema),
    defaultValues: {
      nombre: "",
      periodicidad: "anual",
      importe: 0,
      moneda: "MXN",
      impuestos_pct: 0,
      renovacion_automatica: false,
    },
  });

  useEffect(() => {
    if (suscripcion) {
      form.reset({
        nombre: suscripcion.nombre ?? "",
        categoria_id: suscripcion.categoria_id ?? "",
        proveedor_id: suscripcion.proveedor_id ?? "",
        descripcion: suscripcion.descripcion ?? "",
        url_panel: suscripcion.url_panel ?? "",
        cuenta: suscripcion.cuenta ?? "",
        responsable_id: suscripcion.responsable_id ?? "",
        business_unit_id: suscripcion.business_unit_id ?? "",
        fecha_contratacion: suscripcion.fecha_contratacion ?? "",
        fecha_inicio: suscripcion.fecha_inicio ?? "",
        fecha_vencimiento: suscripcion.fecha_vencimiento ?? "",
        fecha_proxima_renovacion: suscripcion.fecha_proxima_renovacion ?? "",
        periodicidad: suscripcion.periodicidad,
        dias_periodicidad: suscripcion.dias_periodicidad ?? undefined,
        importe: Number(suscripcion.importe) || 0,
        moneda: (suscripcion.moneda || "MXN") as "MXN" | "USD" | "EUR",
        impuestos_pct: Number(suscripcion.impuestos_pct) || 0,
        metodo_pago: suscripcion.metodo_pago ?? "",
        proximo_cargo: suscripcion.proximo_cargo ?? "",
        renovacion_automatica: suscripcion.renovacion_automatica,
        periodo_cancelacion_dias: suscripcion.periodo_cancelacion_dias ?? undefined,
        referencia_contrato: suscripcion.referencia_contrato ?? "",
        observaciones: suscripcion.observaciones ?? "",
      });
    }
  }, [suscripcion, form]);

  const periodicidadWatch = form.watch("periodicidad");
  const importeWatch = form.watch("importe");
  const impuestosWatch = form.watch("impuestos_pct");
  const monedaWatch = form.watch("moneda");
  const diasWatch = form.watch("dias_periodicidad");

  const previa = useMemo(() => {
    const importe = Number(importeWatch) || 0;
    const impuestos = Number(impuestosWatch) || 0;
    const total = importe * (1 + impuestos / 100);
    const mes = gastoMensualEquivalente({
      importe,
      impuestos_pct: impuestos,
      periodicidad: periodicidadWatch as Periodicidad,
      dias_periodicidad: diasWatch ?? null,
    });
    return { total, mes };
  }, [importeWatch, impuestosWatch, periodicidadWatch, diasWatch]);

  const guardar = form.handleSubmit(async (valores) => {
    if (!user) return;
    setEnviando(true);
    try {
      const payload = {
        ...valores,
        categoria_id: valores.categoria_id || null,
        proveedor_id: valores.proveedor_id || null,
        responsable_id: valores.responsable_id || null,
        business_unit_id: valores.business_unit_id || null,
        fecha_contratacion: valores.fecha_contratacion || null,
        fecha_inicio: valores.fecha_inicio || null,
        fecha_vencimiento: valores.fecha_vencimiento || null,
        fecha_proxima_renovacion: valores.fecha_proxima_renovacion || null,
        proximo_cargo: valores.proximo_cargo || null,
        dias_periodicidad:
          valores.periodicidad === "personalizada" ? (valores.dias_periodicidad ?? null) : null,
        periodo_cancelacion_dias: valores.periodo_cancelacion_dias || null,
      };
      if (esEdicion && id) {
        await updateSuscripcion(id, payload, "Edición de suscripción");
        toast({ title: "Suscripción actualizada" });
        queryClient.invalidateQueries({ queryKey: ["subscription", id] });
        queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
        navigate(`/servicios/suscripciones/${id}`);
      } else {
        const creada = await createSuscripcion(payload, user.id);
        toast({ title: "Suscripción registrada" });
        queryClient.invalidateQueries({ queryKey: ["subscriptions"] });
        queryClient.invalidateQueries({ queryKey: ["subscriptionStats"] });
        navigate(`/servicios/suscripciones/${creada.id}`);
      }
    } catch (e) {
      toast({
        title: "Error al guardar",
        description: e instanceof Error ? e.message : "Error inesperado",
        variant: "destructive",
      });
    } finally {
      setEnviando(false);
    }
  });

  const titulo = esEdicion ? `Editar: ${suscripcion?.nombre ?? "…"}` : "Nueva suscripción";

  return (
    <ServiciosPage
      title={titulo}
      description="Datos generales, información contractual y financiera del servicio."
      sinNavegacion
    >
      <Form {...form}>
        <form onSubmit={guardar} className="space-y-4 pb-20">
          <ServiciosCard titulo="Identidad" cuerpoClassName="grid gap-3 px-4 py-4 md:grid-cols-2">
            <FormField
              name="nombre"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nombre del servicio *</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} placeholder="Ej. Dominio ejemplo.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="categoria_id"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Categoría</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || undefined}>
                    <FormControl>
                      <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                        <SelectValue placeholder="Selecciona…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                      {(categorias ?? []).map((c) => (
                        <SelectItem key={c.id} value={c.id} className={SERVICIOS_SELECT_ITEM}>
                          {c.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="proveedor_id"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Proveedor</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || undefined}>
                    <FormControl>
                      <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                        <SelectValue placeholder="Selecciona…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                      {(proveedores ?? []).map((p) => (
                        <SelectItem key={p.id} value={p.id} className={SERVICIOS_SELECT_ITEM}>
                          {p.nombre}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="responsable_id"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Responsable interno</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || undefined}>
                    <FormControl>
                      <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                        <SelectValue placeholder="Selecciona…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                      {(responsables ?? []).map((r) => (
                        <SelectItem key={r.id} value={r.id} className={SERVICIOS_SELECT_ITEM}>
                          {r.full_name || r.username}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="business_unit_id"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Unidad de negocio</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || undefined}>
                    <FormControl>
                      <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                        <SelectValue placeholder="Selecciona…" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                      {(unidades ?? []).map((u) => (
                        <SelectItem key={u.id} value={u.id} className={SERVICIOS_SELECT_ITEM}>
                          {u.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="url_panel"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>URL del servicio o panel</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} placeholder="https://panel.ejemplo.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="cuenta"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cuenta o usuario asociado</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} placeholder="Sin secretos: solo identificación" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="referencia_contrato"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Referencia de contrato o factura</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="md:col-span-2">
              <FormField
                name="descripcion"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Descripción</FormLabel>
                    <FormControl>
                      <Textarea className={SERVICIOS_TEXTAREA} rows={2} placeholder="Qué cubre el servicio y a quién sirve" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </ServiciosCard>

          <ServiciosCard
            titulo="Contrato y vigencias"
            descripcion="Las fechas alimentan el estado del servicio y la agenda de vencimientos."
            cuerpoClassName="grid gap-3 px-4 py-4 md:grid-cols-4"
          >
            <div className="space-y-1">
              <Label className={SERVICIOS_LABEL}>Fecha de contratación</Label>
              <CampoFecha control={form.control} name="fecha_contratacion" />
            </div>
            <div className="space-y-1">
              <Label className={SERVICIOS_LABEL}>Fecha de inicio</Label>
              <CampoFecha control={form.control} name="fecha_inicio" />
            </div>
            <div className="space-y-1">
              <Label className={SERVICIOS_LABEL}>Fecha de vencimiento</Label>
              <CampoFecha control={form.control} name="fecha_vencimiento" />
            </div>
            <div className="space-y-1">
              <Label className={SERVICIOS_LABEL}>Próxima renovación</Label>
              <CampoFecha control={form.control} name="fecha_proxima_renovacion" />
            </div>
            <FormField
              name="periodicidad"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Periodicidad</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                      {Object.entries(ETIQUETAS_PERIODICIDAD).map(([v, lbl]) => (
                        <SelectItem key={v} value={v} className={SERVICIOS_SELECT_ITEM}>
                          {lbl}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {periodicidadWatch === "personalizada" && (
              <FormField
                name="dias_periodicidad"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Días de periodicidad *</FormLabel>
                    <FormControl>
                      <Input className={SERVICIOS_INPUT} type="number" min={1} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              name="periodo_cancelacion_dias"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cancelación anticipada (días)</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} type="number" min={0} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex items-center gap-2 pt-6 md:col-span-2">
              <FormField
                name="renovacion_automatica"
                control={form.control}
                render={({ field }) => (
                  <FormItem className="flex items-center gap-2 space-y-0">
                    <FormControl>
                      <Switch
                        className={SERVICIOS_SWITCH}
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        id="renovacion-automatica"
                      />
                    </FormControl>
                    <FormLabel className="mb-0">Renovación automática</FormLabel>
                  </FormItem>
                )}
              />
            </div>
            <div className="md:col-span-4">
              <FormField
                name="observaciones"
                control={form.control}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Observaciones</FormLabel>
                    <FormControl>
                      <Textarea className={SERVICIOS_TEXTAREA} rows={2} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </ServiciosCard>

          <ServiciosCard
            titulo="Importe"
            descripcion="Se guarda el importe por periodo; el gasto mensual equivalente se calcula automáticamente."
            cuerpoClassName="grid gap-3 px-4 py-4 md:grid-cols-4"
          >
            <FormField
              name="importe"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Importe *</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} type="number" step="0.01" min={0} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="moneda"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Moneda</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger className={SERVICIOS_SELECT_TRIGGER}>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className={SERVICIOS_SELECT_CONTENT}>
                      {Monedas.map((m) => (
                        <SelectItem key={m} value={m} className={SERVICIOS_SELECT_ITEM}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              name="impuestos_pct"
              control={form.control}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Impuestos (%)</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} type="number" step="0.01" min={0} max={100} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-1">
              <Label className={SERVICIOS_LABEL}>Fecha del próximo cargo</Label>
              <CampoFecha control={form.control} name="proximo_cargo" />
            </div>
            <FormField
              name="metodo_pago"
              control={form.control}
              render={({ field }) => (
                <FormItem className="md:col-span-2">
                  <FormLabel>Método de pago</FormLabel>
                  <FormControl>
                    <Input className={SERVICIOS_INPUT} placeholder="Tarjeta / transferencia / órden…" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-3 md:col-span-2">
              <p className="text-xs font-medium text-muted-foreground">
                Cálculo con {monedaWatch}
              </p>
              <p className="mt-1.5 text-lg font-semibold leading-none tabular-nums">
                {formatearMoneda(previa.mes, monedaWatch)}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  gasto mensual equivalente
                </span>
              </p>
              <p className="type-meta mt-1.5 tabular-nums">
                Total con impuestos por periodo: {formatearMoneda(previa.total, monedaWatch)}
              </p>
            </div>
          </ServiciosCard>

          {/* Barra de acciones fija: guardar sin recorrer el formulario */}
          <div className="sticky bottom-0 z-10 -mx-4 border-t border-white/[0.06] bg-[#0B0E14]/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="type-meta">
                Los pagos se registran en el historial cuando ocurren; nunca de forma automática por
                fecha.
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className={SERVICIOS_BUTTON_OUTLINE}
                  asChild
                >
                  <Link to={esEdicion && id ? `/servicios/suscripciones/${id}` : "/servicios/suscripciones"}>
                    <ArrowLeft className="mr-2 h-4 w-4" aria-hidden />
                    Cancelar
                  </Link>
                </Button>
                <Button
                  type="submit"
                  disabled={enviando}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                >
                  {enviando ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <Save className="mr-2 h-4 w-4" aria-hidden />
                  )}
                  {esEdicion ? "Guardar cambios" : "Registrar suscripción"}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </Form>
    </ServiciosPage>
  );
};

/** DatePicker conectado a RHF (value/onChange del campo). */
import type { Control, FieldValues, Path } from "react-hook-form";
function CampoFecha<T extends FieldValues>({
  control,
  name,
}: {
  control: Control<T>;
  name: Path<T>;
}) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormControl>
            <DatePickerField value={field.value} onChange={field.onChange} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

export default SuscripcionForm;

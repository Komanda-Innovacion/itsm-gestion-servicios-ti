import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  FileText,
  Package,
  Calendar,
  DollarSign,
  User,
  Building2,
  Loader2,
  CheckCircle,
  ArrowRightCircle,
  Clock,
  Send,
  Pencil,
  Trash2,
  ShieldCheck,
} from "lucide-react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { toast } from "sonner";
import {
  prepareOptimistic,
  removeListItem,
  restoreQueries,
  updateItemQuery,
} from "@/lib/optimisticUpdate";

const FACTURAS_QUERY_KEY = ["facturas"];

type FacturaEstado = { id: string; nombre: string } & Record<string, unknown>;
type FacturaRecord = { id: string } & Record<string, unknown>;

const FacturaDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isDelivering, setIsDelivering] = useState(false);

  const { data: factura, isLoading } = useQuery({
    queryKey: ["factura", id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("facturas")
        .select(`
          *,
          purchases(
            id,
            invoice,
            date,
            total_sin_iva,
            suppliers(name)
          ),
          factura_estados(*),
          factura_entregas(*)
        `)
        .eq("id", id)
        .single();

      if (error) throw error;
      return data;
    },
  });

  const entrega = (() => {
    const raw = (factura as any)?.factura_entregas;
    return Array.isArray(raw) ? raw[0] : raw;
  })();

  // Catálogo de estados de factura: permite reflejar el cambio de estado
  // en la interfaz antes de que el servidor responda.
  const { data: facturaEstados = [] } = useQuery({
    queryKey: ["factura-estados"],
    queryFn: async () => {
      const { data } = await (supabase as any).from("factura_estados").select("*");
      return (data ?? []) as FacturaEstado[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: entregaTIPerfil } = useQuery({
    queryKey: ["factura-entrega-ti-perfil", entrega?.usuario_entrega_id],
    queryFn: async () => {
      const userId = entrega?.usuario_entrega_id;
      if (!userId) return null;
      const { data } = await (supabase as any)
        .from("profiles")
        .select("full_name, email")
        .eq("id", userId)
        .single();
      return data;
    },
    enabled: !!entrega?.usuario_entrega_id,
  });

  const { data: historial } = useQuery({
    queryKey: ["factura-historial", id],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("factura_historial")
        .select("*, estado_nuevo:factura_estados!factura_historial_estado_nuevo_id_fkey(*)")
        .eq("factura_id", id)
        .order("timestamp", { ascending: true });

      if (error) throw error;
      return data || [];
    },
    enabled: !!factura,
  });

  const deliverMutation = useMutation({
    mutationFn: async () => {
      const { data: userData } = await supabase.auth.getUser();

      const { data: estados } = await (supabase as any).from("factura_estados").select("*");

      const estadoValidada = estados?.find((e: any) => e.nombre === "validada");
      const estadoRegistradaTI = estados?.find((e: any) => e.nombre === "registrada_ti");
      const estadoEntregada = estados?.find((e: any) => e.nombre === "entregada");

      if (!estadoEntregada) {
        throw new Error("Estados no encontrados");
      }

      const { error } = await (supabase as any)
        .from("facturas")
        .update({
          estado_actual_id: estadoEntregada.id,
          updated_at: nowUTC(),
        })
        .eq("id", id)
        .in("estado_actual_id", [estadoValidada?.id, estadoRegistradaTI?.id].filter(Boolean));

      if (error) throw error;

      await (supabase as any).from("factura_entregas").insert({
        factura_id: id,
        usuario_entrega_id: userData.user?.id || null,
        tipo_entrega: "email",
        observaciones: "Entregada por TI",
      });

      const estadoAnteriorId = estadoValidada?.id || estadoRegistradaTI?.id;
      await (supabase as any).from("factura_historial").insert({
        factura_id: id,
        estado_anterior_id: estadoAnteriorId,
        estado_nuevo_id: estadoEntregada.id,
        usuario_id: userData.user?.id || null,
        accion: "entregada",
        comentario: "Entregada a Administración por TI",
      });

      const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
      await fetch(`${SUPABASE_URL}/functions/v1/send-factura-notification`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facturaId: id }),
      });
    },
    onMutate: async () => {
      const snapshot = await prepareOptimistic(queryClient, ["factura", id]);
      const estadoEntregada = facturaEstados.find((e) => e.nombre === "entregada");
      if (estadoEntregada) {
        updateItemQuery<FacturaRecord>(queryClient, ["factura", id], {
          estado_actual_id: estadoEntregada.id,
          updated_at: nowUTC(),
          factura_estados: estadoEntregada,
        });
      }
      return { snapshot };
    },
    onSuccess: () => {
      toast.success("Factura entregada a Administración");
      queryClient.invalidateQueries({ queryKey: ["factura", id] });
      queryClient.invalidateQueries({ queryKey: ["factura-historial", id] });
      queryClient.invalidateQueries({ queryKey: FACTURAS_QUERY_KEY });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al entregar factura: " + error.message);
    },
  });

  const handleDeliver = () => {
    if (window.confirm("¿Estás seguro de entregar esta factura a Administración?")) {
      deliverMutation.mutate();
    }
  };

  const handleValidate = () => {
    if (window.confirm("¿Validar esta factura?")) {
      validateMutation.mutate();
    }
  };

  const validateMutation = useMutation({
    mutationFn: async () => {
      const { data: userData } = await supabase.auth.getUser();

      const { data: estados } = await (supabase as any).from("factura_estados").select("*");

      const estadoRegistrada = estados?.find((e: any) => e.nombre === "registrada_ti");
      const estadoValidada = estados?.find((e: any) => e.nombre === "validada");

      if (!estadoRegistrada || !estadoValidada) {
        throw new Error("Estados no encontrados");
      }

      const { error } = await (supabase as any)
        .from("facturas")
        .update({
          estado_actual_id: estadoValidada.id,
          usuario_valida_id: userData.user?.id || null,
          fecha_validacion: nowUTC(),
          updated_at: nowUTC(),
        })
        .eq("id", id)
        .eq("estado_actual_id", estadoRegistrada.id);

      if (error) throw error;

      await (supabase as any).from("factura_historial").insert({
        factura_id: id,
        estado_anterior_id: estadoRegistrada.id,
        estado_nuevo_id: estadoValidada.id,
        usuario_id: userData.user?.id || null,
        accion: "validada",
        comentario: "Factura validada por TI",
      });
    },
    onMutate: async () => {
      const snapshot = await prepareOptimistic(queryClient, ["factura", id]);
      const estadoValidada = facturaEstados.find((e) => e.nombre === "validada");
      if (estadoValidada) {
        updateItemQuery<FacturaRecord>(queryClient, ["factura", id], {
          estado_actual_id: estadoValidada.id,
          fecha_validacion: nowUTC(),
          updated_at: nowUTC(),
          factura_estados: estadoValidada,
        });
      }
      return { snapshot };
    },
    onSuccess: () => {
      toast.success("Factura validada");
      queryClient.invalidateQueries({ queryKey: ["factura", id] });
      queryClient.invalidateQueries({ queryKey: ["factura-historial", id] });
      queryClient.invalidateQueries({ queryKey: FACTURAS_QUERY_KEY });
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al validar factura: " + error.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const { error } = await (supabase as any).from("facturas").delete().eq("id", id);

      if (error) throw error;
    },
    onMutate: async () => {
      const snapshot = await prepareOptimistic(queryClient, FACTURAS_QUERY_KEY);
      removeListItem<FacturaRecord>(queryClient, FACTURAS_QUERY_KEY, id);
      return { snapshot };
    },
    onSuccess: () => {
      toast.success("Factura eliminada");
      queryClient.invalidateQueries({ queryKey: FACTURAS_QUERY_KEY });
      navigate("/facturas");
    },
    onError: (error, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al eliminar factura: " + error.message);
    },
  });

  const resendMutation = useMutation({
    mutationFn: async () => {
      const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
      const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const response = await fetch(`${SUPABASE_URL}/functions/v1/send-factura-notification`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token || SUPABASE_ANON_KEY}`,
          apikey: SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ facturaId: id }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "Error al reenviar notificación");
      }
      return response.json();
    },
    onSuccess: () => {
      toast.success("Notificación reenviada correctamente");
    },
    onError: (error) => {
      toast.error("Error al reenviar: " + error.message);
    },
  });

  const handleDelete = () => {
    if (
      window.confirm("¿Estás seguro de eliminar esta factura? Esta acción no se puede deshacer.")
    ) {
      deleteMutation.mutate();
    }
  };

  const getEstadoColor = (estadoNombre: string) => {
    switch (estadoNombre) {
      case "registrada_ti":
        return "bg-blue-500";
      case "validada":
        return "bg-amber-500";
      case "pendiente_entrega":
        return "bg-orange-500";
      case "entregada":
        return "bg-purple-500";
      case "confirmada":
        return "bg-green-500";
      default:
        return "bg-gray-500";
    }
  };

  const getEstadoLabel = (estadoNombre: string) => {
    switch (estadoNombre) {
      case "registrada_ti":
        return "Registrada TI";
      case "validada":
        return "Validada";
      case "pendiente_entrega":
        return "Pendiente Entrega";
      case "entregada":
        return "Entregada";
      case "confirmada":
        return "Confirmada";
      default:
        return estadoNombre;
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!factura) {
    return (
      <div className="container mx-auto py-6">
        <p>Factura no encontrada</p>
        <Button onClick={() => navigate("/facturas")}>Volver</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => navigate("/facturas")} className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            Volver a facturas
          </Button>
          {factura.factura_estados?.nombre === "registrada_ti" && (
            <Button
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              variant="destructive"
              className="gap-2"
            >
              {deleteMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Eliminar
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          {factura.factura_estados?.nombre === "registrada_ti" && (
            <Button
              onClick={handleValidate}
              disabled={validateMutation.isPending}
              variant="default"
              className="gap-2"
            >
              {validateMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              Validar
            </Button>
          )}
          {(factura.factura_estados?.nombre === "validada" ||
            factura.factura_estados?.nombre === "registrada_ti") && (
            <Button onClick={handleDeliver} disabled={deliverMutation.isPending} className="gap-2">
              {deliverMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Entregar a Administración
            </Button>
          )}
          {factura.factura_estados?.nombre === "entregada" && (
            <Button
              onClick={() => resendMutation.mutate()}
              disabled={resendMutation.isPending}
              variant="outline"
              className="gap-2"
            >
              {resendMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Reenviar Notificación
            </Button>
          )}
        </div>
      </div>

      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="h-6 w-6" />
            {factura.folio}
          </h1>
          <p className="text-muted-foreground">{factura.proveedor}</p>
        </div>
        <Badge className={getEstadoColor(factura.factura_estados?.nombre)}>
          {getEstadoLabel(factura.factura_estados?.nombre)}
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Datos de la Factura</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <FileText className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Número de Factura</p>
                <p className="font-medium">{factura.numero_factura}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Calendar className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Fecha de Factura</p>
                <p className="font-medium">
                  {format(new Date(factura.fecha_factura), "dd MMMM yyyy", { locale: es })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Clock className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Fecha de Registro</p>
                <p className="font-medium">
                  {factura.fecha_registro
                    ? format(new Date(factura.fecha_registro), "dd MMMM yyyy HH:mm", { locale: es })
                    : "N/A"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <DollarSign className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Monto Total</p>
                <p className="font-medium text-lg">
                  ${factura.monto.toLocaleString("es-MX", { minimumFractionDigits: 2 })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Building2 className="h-5 w-5 text-muted-foreground" />
              <div>
                <p className="text-sm text-muted-foreground">Tipo de Compra</p>
                <p className="font-medium capitalize">{factura.tipo_compra}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {factura.purchases && (
          <Card className="border-green-200 dark:border-green-800">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <Package className="h-5 w-5 text-green-500" />
                Compra Vinculada
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <FileText className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Número de Compra</p>
                  <p className="font-medium">{factura.purchases.invoice}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Building2 className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Proveedor</p>
                  <p className="font-medium">{factura.purchases.suppliers?.name || "N/A"}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <DollarSign className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-sm text-muted-foreground">Total sin IVA</p>
                  <p className="font-medium">
                    $
                    {(factura.purchases.total_sin_iva || 0).toLocaleString("es-MX", {
                      minimumFractionDigits: 2,
                    })}
                  </p>
                </div>
              </div>
              {factura.purchases.assets && factura.purchases.assets.length > 0 && (
                <div>
                  <p className="text-sm text-muted-foreground mb-2">
                    Activos ({factura.purchases.assets.length})
                  </p>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {factura.purchases.assets.map((asset: any) => (
                      <div key={asset.id} className="text-sm p-2 bg-muted rounded">
                        <p className="font-medium">
                          {asset.description || asset.serie || "Sin descripción"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {asset.business_units?.name} - {asset.equipment_types?.name}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {!factura.purchases && (
          <Card className="border-dashed">
            <CardContent className="py-8 text-center">
              <Package className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-muted-foreground">No hay compra vinculada</p>
            </CardContent>
          </Card>
        )}
      </div>

      {(() => {
        const estado = (factura as any)?.factura_estados?.nombre;
        const fechaValid = (factura as any)?.fecha_validacion;

        if (!entrega && !fechaValid) return null;

        return (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-green-500" />
                Recepción
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="flex items-center gap-3">
                  <User className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-sm text-muted-foreground">Enviada por (TI)</p>
                    <p className="font-medium">
                      {entregaTIPerfil?.full_name || entregaTIPerfil?.email || "N/A"}
                    </p>
                  </div>
                </div>
                {entrega?.fecha_entrega && (
                  <div className="flex items-center gap-3">
                    <Calendar className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Fecha de entrega</p>
                      <p className="font-medium">
                        {format(new Date(entrega.fecha_entrega), "dd MMM yyyy", { locale: es })}
                      </p>
                    </div>
                  </div>
                )}
                {entrega?.fecha_entrega && (
                  <div className="flex items-center gap-3">
                    <Clock className="h-5 w-5 text-muted-foreground" />
                    <div>
                      <p className="text-sm text-muted-foreground">Hora de entrega</p>
                      <p className="font-medium">
                        {format(new Date(entrega.fecha_entrega), "HH:mm", { locale: es })}
                      </p>
                    </div>
                  </div>
                )}
                {entrega?.fecha_recepcion && (
                  <>
                    <div className="flex items-center gap-3">
                      <Calendar className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm text-muted-foreground">Fecha de recepción</p>
                        <p className="font-medium">
                          {format(new Date(entrega.fecha_recepcion), "dd MMM yyyy", { locale: es })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Clock className="h-5 w-5 text-green-600" />
                      <div>
                        <p className="text-sm text-muted-foreground">Hora de recepción</p>
                        <p className="font-medium">
                          {format(new Date(entrega.fecha_recepcion), "HH:mm", { locale: es })}
                        </p>
                      </div>
                    </div>
                  </>
                )}
                {!entrega?.fecha_recepcion && estado === "entregada" && (
                  <div className="flex items-center gap-3">
                    <Clock className="h-5 w-5 text-amber-500" />
                    <div>
                      <p className="text-sm text-muted-foreground">Recepción</p>
                      <p className="font-medium text-amber-600">Pendiente de confirmación</p>
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })()}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Historial de Cambios</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {historial
              ?.slice()
              .reverse()
              .map((item: any, index: number) => (
                <div key={item.id} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                      {index === 0 ? (
                        <Clock className="h-4 w-4 text-primary" />
                      ) : (
                        <ArrowRightCircle className="h-4 w-4 text-primary" />
                      )}
                    </div>
                    {index < (historial?.length || 0) - 1 && (
                      <div className="w-0.5 h-full bg-border mt-1" />
                    )}
                  </div>
                  <div className="flex-1 pb-4">
                    <p className="font-medium">{getEstadoLabel(item.estado_nuevo?.nombre)}</p>
                    <p className="text-sm text-muted-foreground">
                      {format(new Date(item.timestamp), "dd MMM yyyy HH:mm", { locale: es })}
                    </p>
                    {item.comentario && <p className="text-sm mt-1">{item.comentario}</p>}
                  </div>
                </div>
              ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default FacturaDetail;

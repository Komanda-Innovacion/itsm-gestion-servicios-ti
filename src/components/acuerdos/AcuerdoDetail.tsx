import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AcuerdoTimeline } from "./AcuerdoTimeline";
import { AcuerdoComments } from "./AcuerdoComments";
import {
  ArrowLeft,
  Edit,
  Calendar,
  User,
  Building2,
  AlertTriangle,
  Clock,
  CheckCircle2,
  FileText,
  Link as LinkIcon,
  Tag,
  Trash2,
  PlusCircle,
  Ticket,
  ShoppingCart,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { acuerdoService } from "@/services/acuerdoService";
import {
  ACUERDO_ESTADO_CONFIG,
  ACUERDO_PRIORIDAD_CONFIG,
  ACUERDO_ORIGEN_LABELS,
  type Acuerdo,
} from "@/types/acuerdos";
import { toast } from "sonner";
import {
  prepareOptimistic,
  removeListItem,
  restoreQueries,
  updateItemQuery,
} from "@/lib/optimisticUpdate";

const ACUERDOS_QUERY_KEY = ["acuerdos"];

interface AcuerdoDetailProps {
  acuerdo: Acuerdo;
}

function getInitials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);
}

const estadoActions = [
  { estado: "pendiente", label: "Pendiente", variant: "secondary" as const },
  { estado: "en_proceso", label: "En Proceso", variant: "default" as const },
  { estado: "en_espera", label: "En Espera", variant: "outline" as const },
  { estado: "completado", label: "Completado", variant: "default" as const },
  { estado: "cancelado", label: "Cancelado", variant: "secondary" as const },
];

export function AcuerdoDetail({ acuerdo }: AcuerdoDetailProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [nuevoAvance, setNuevoAvance] = useState(acuerdo.porcentaje_avance);

  const estadoConfig = ACUERDO_ESTADO_CONFIG[acuerdo.estado] || {
    label: acuerdo.estado,
    variant: "secondary" as const,
  };
  const prioConfig = ACUERDO_PRIORIDAD_CONFIG[acuerdo.prioridad] || {
    label: acuerdo.prioridad,
    variant: "secondary" as const,
  };

  const isVencido =
    acuerdo.fecha_compromiso &&
    new Date(acuerdo.fecha_compromiso) < new Date() &&
    !["completado", "cancelado"].includes(acuerdo.estado);

  const estadoMutation = useMutation({
    mutationFn: (estado: string) => acuerdoService.updateEstado(acuerdo.id, estado),
    onMutate: async (estado) => {
      const snapshot = await prepareOptimistic(queryClient, ["acuerdo", acuerdo.id]);
      updateItemQuery<Acuerdo>(queryClient, ["acuerdo", acuerdo.id], {
        estado: estado as Acuerdo["estado"],
      });
      return { snapshot };
    },
    onError: (error: any, _estado, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al actualizar estado: " + error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["acuerdo", acuerdo.id] });
      toast.success("Estado actualizado");
    },
  });

  const avanceMutation = useMutation({
    mutationFn: (pct: number) => acuerdoService.updateAvance(acuerdo.id, pct),
    onMutate: async (pct) => {
      const snapshot = await prepareOptimistic(queryClient, ["acuerdo", acuerdo.id]);
      updateItemQuery<Acuerdo>(queryClient, ["acuerdo", acuerdo.id], {
        porcentaje_avance: pct,
      });
      return { snapshot };
    },
    onError: (error: any, _pct, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al actualizar avance: " + error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["acuerdo", acuerdo.id] });
      toast.success("Avance actualizado");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => acuerdoService.delete(acuerdo.id),
    onMutate: async () => {
      const snapshot = await prepareOptimistic(queryClient, ACUERDOS_QUERY_KEY);
      removeListItem<{ id: string }>(queryClient, ACUERDOS_QUERY_KEY, acuerdo.id);
      return { snapshot };
    },
    onError: (error: any, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al eliminar: " + error.message);
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["acuerdo", acuerdo.id] });
      queryClient.invalidateQueries({ queryKey: ACUERDOS_QUERY_KEY });
      toast.success("Acuerdo eliminado");
      navigate("/gestion/acuerdos");
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => navigate("/gestion/acuerdos")}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Volver
        </Button>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}/editar`)}
          >
            <Edit className="h-4 w-4 mr-1" /> Editar
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              if (confirm("¿Eliminar este acuerdo?")) deleteMutation.mutate();
            }}
          >
            <Trash2 className="h-4 w-4 mr-1" /> Eliminar
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <code className="text-sm text-muted-foreground bg-muted px-2 py-0.5 rounded">
                  {acuerdo.folio}
                </code>
                {isVencido && (
                  <Badge variant="destructive" className="gap-1">
                    <AlertTriangle className="h-3 w-3" /> Vencido
                  </Badge>
                )}
              </div>
              <h1 className="text-2xl font-bold">{acuerdo.titulo}</h1>
            </div>
            <div className="flex gap-2">
              <Badge variant={prioConfig.variant as any}>{prioConfig.label}</Badge>
              <Badge variant={estadoConfig.variant as any}>{estadoConfig.label}</Badge>
            </div>
          </div>

          {acuerdo.descripcion && (
            <p className="text-muted-foreground mt-4 whitespace-pre-wrap">{acuerdo.descripcion}</p>
          )}

          <Separator className="my-4" />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Responsable</p>
                <p className="text-sm font-medium">
                  {acuerdo.responsable?.full_name || acuerdo.guest_responsable || "Sin asignar"}
                  {acuerdo.guest_responsable && !acuerdo.responsable && (
                    <Badge variant="outline" className="ml-2 text-[10px]">
                      Invitado
                    </Badge>
                  )}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Área</p>
                <p className="text-sm font-medium">{acuerdo.area || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Origen</p>
                {acuerdo.origen === "minuta" && acuerdo.origen_id ? (
                  <a
                    href={`/gestion/minutas/${acuerdo.origen_id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/gestion/minutas/${acuerdo.origen_id}`);
                    }}
                    className="text-sm font-medium text-primary hover:underline flex items-center gap-1"
                  >
                    {ACUERDO_ORIGEN_LABELS[acuerdo.origen] || acuerdo.origen}
                    <ArrowLeft className="h-3 w-3 rotate-180" />
                  </a>
                ) : (
                  <p className="text-sm font-medium">
                    {ACUERDO_ORIGEN_LABELS[acuerdo.origen] || acuerdo.origen}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Creado</p>
                <p className="text-sm font-medium">
                  {format(new Date(acuerdo.created_at), "dd/MM/yyyy", { locale: es })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Compromiso</p>
                <p className={`text-sm font-medium ${isVencido ? "text-red-500" : ""}`}>
                  {acuerdo.fecha_compromiso
                    ? format(new Date(acuerdo.fecha_compromiso), "dd/MM/yyyy", { locale: es })
                    : "Sin fecha"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Completado</p>
                <p className="text-sm font-medium">
                  {acuerdo.fecha_completado
                    ? format(new Date(acuerdo.fecha_completado), "dd/MM/yyyy", { locale: es })
                    : "—"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Proyecto</p>
                <p className="text-sm font-medium">{acuerdo.proyecto || "—"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">UN</p>
                <p className="text-sm font-medium">{acuerdo.unidad_negocio?.name || "—"}</p>
              </div>
            </div>
          </div>

          <Separator className="my-4" />

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium">Avance: {acuerdo.porcentaje_avance}%</p>
              <div className="flex items-center gap-2">
                {[25, 50, 75, 100].map((pct) => (
                  <Button
                    key={pct}
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setNuevoAvance(pct);
                      avanceMutation.mutate(pct);
                    }}
                    disabled={avanceMutation.isPending}
                  >
                    {pct}%
                  </Button>
                ))}
              </div>
            </div>
            <Progress value={acuerdo.porcentaje_avance} className="h-2" />
          </div>

          {acuerdo.observaciones && (
            <>
              <Separator className="my-4" />
              <div>
                <p className="text-sm font-medium mb-1">Observaciones</p>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                  {acuerdo.observaciones}
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Estado actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Cambiar Estado</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 flex-wrap">
            {estadoActions.map((action) => (
              <Button
                key={action.estado}
                variant={action.variant}
                size="sm"
                onClick={() => estadoMutation.mutate(action.estado)}
                disabled={acuerdo.estado === action.estado || estadoMutation.isPending}
              >
                {action.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Integrations */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Integraciones</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" size="sm">
              <Ticket className="h-4 w-4 mr-1" /> Crear Ticket
            </Button>
            <Button variant="outline" size="sm">
              <ShoppingCart className="h-4 w-4 mr-1" /> Crear Solicitud de Compra
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Participantes */}
      {acuerdo.participantes && acuerdo.participantes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">
              Participantes ({acuerdo.participantes.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-3 flex-wrap">
              {acuerdo.participantes.map((p) => (
                <div key={p.id} className="flex items-center gap-2 bg-muted rounded-full px-3 py-1">
                  <Avatar className="h-6 w-6">
                    <AvatarFallback className="text-[10px]">
                      {getInitials(p.profile?.full_name)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm">{p.profile?.full_name || "Usuario"}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Relaciones */}
      {acuerdo.relaciones && acuerdo.relaciones.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Relaciones ({acuerdo.relaciones.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {acuerdo.relaciones.map((r) => (
                <div key={r.id} className="flex items-center gap-2 text-sm">
                  <LinkIcon className="h-4 w-4 text-muted-foreground" />
                  <Badge variant="outline">{r.entidad_tipo}</Badge>
                  <code className="text-xs text-muted-foreground">{r.entidad_id}</code>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tabs: Comentarios / Timeline */}
      <Tabs defaultValue="comentarios">
        <TabsList>
          <TabsTrigger value="comentarios">
            Comentarios ({acuerdo.comentarios?.length || 0})
          </TabsTrigger>
          <TabsTrigger value="timeline">Historial ({acuerdo.historial?.length || 0})</TabsTrigger>
          <TabsTrigger value="adjuntos">Adjuntos ({acuerdo.adjuntos?.length || 0})</TabsTrigger>
        </TabsList>
        <TabsContent value="comentarios">
          <Card>
            <CardContent className="p-4">
              <AcuerdoComments acuerdoId={acuerdo.id} comentarios={acuerdo.comentarios || []} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="timeline">
          <Card>
            <CardContent className="p-4">
              <AcuerdoTimeline historial={acuerdo.historial || []} />
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="adjuntos">
          <Card>
            <CardContent className="p-4">
              {!acuerdo.adjuntos || acuerdo.adjuntos.length === 0 ? (
                <p className="text-center text-muted-foreground py-4">Sin adjuntos</p>
              ) : (
                <div className="space-y-2">
                  {acuerdo.adjuntos.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between p-2 rounded-lg border"
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm">{a.nombre_archivo}</span>
                        <span className="text-xs text-muted-foreground">
                          ({a.tamano_bytes ? Math.round(a.tamano_bytes / 1024) : 0} KB)
                        </span>
                      </div>
                      <Button variant="ghost" size="sm" asChild>
                        <a href={a.url} target="_blank" rel="noopener noreferrer">
                          Ver
                        </a>
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

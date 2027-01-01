import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
  Ticket,
  ShoppingCart,
  Loader2,
  ArrowRight,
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
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BADGE_WARNING,
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_PROGRESS_BAR,
  GESTION_PROGRESS_TRACK,
  GESTION_SURFACE,
  GESTION_TABS_LIST,
  GESTION_TAB_TRIGGER,
} from "@/components/gestion/gestionStyles";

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
  { estado: "pendiente", label: "Pendiente" },
  { estado: "en_proceso", label: "En proceso" },
  { estado: "en_espera", label: "En espera" },
  { estado: "completado", label: "Completado" },
  { estado: "cancelado", label: "Cancelado" },
];

const ESTADO_CLASS: Record<string, string> = {
  pendiente: GESTION_BADGE_NEUTRAL,
  en_proceso: GESTION_BADGE_INFO,
  en_espera: GESTION_BADGE_WARNING,
  completado: GESTION_BADGE_SUCCESS,
  cancelado: GESTION_BADGE_NEUTRAL,
  vencido: GESTION_BADGE_DANGER,
};

const PRIORIDAD_CLASS: Record<string, string> = {
  baja: GESTION_BADGE_NEUTRAL,
  media: GESTION_BADGE_INFO,
  alta: GESTION_BADGE_WARNING,
  critica: GESTION_BADGE_DANGER,
};

export function AcuerdoDetail({ acuerdo }: AcuerdoDetailProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [nuevoAvance, setNuevoAvance] = useState(acuerdo.porcentaje_avance);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const estadoConfig = ACUERDO_ESTADO_CONFIG[acuerdo.estado] || {
    label: acuerdo.estado,
  };
  const prioConfig = ACUERDO_PRIORIDAD_CONFIG[acuerdo.prioridad] || {
    label: acuerdo.prioridad,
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

  const metaItems = [
    {
      icon: User,
      label: "Responsable",
      value: (
        <>
          {acuerdo.responsable?.full_name || acuerdo.guest_responsable || "Sin asignar"}
          {acuerdo.guest_responsable && !acuerdo.responsable && (
            <Badge
              variant="outline"
              className="ml-2 h-4 border-white/10 bg-white/[0.06] px-1.5 py-0 text-[10px] text-slate-400"
            >
              Invitado
            </Badge>
          )}
        </>
      ),
    },
    { icon: Building2, label: "Área", value: acuerdo.area || "—" },
    {
      icon: Tag,
      label: "Origen",
      value:
        acuerdo.origen === "minuta" && acuerdo.origen_id ? (
          <button
            type="button"
            onClick={() => navigate(`/gestion/minutas/${acuerdo.origen_id}`)}
            className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 hover:underline"
          >
            {ACUERDO_ORIGEN_LABELS[acuerdo.origen] || acuerdo.origen}
            <ArrowRight className="h-3 w-3" />
          </button>
        ) : (
          ACUERDO_ORIGEN_LABELS[acuerdo.origen] || acuerdo.origen
        ),
    },
    {
      icon: Calendar,
      label: "Creado",
      value: (
        <span className="tabular-nums">
          {format(new Date(acuerdo.created_at), "dd MMM yyyy", { locale: es })}
        </span>
      ),
    },
    {
      icon: Clock,
      label: "Compromiso",
      value: (
        <span className={cn("tabular-nums", isVencido && "text-rose-400")}>
          {acuerdo.fecha_compromiso
            ? format(new Date(acuerdo.fecha_compromiso), "dd MMM yyyy", { locale: es })
            : "Sin fecha"}
        </span>
      ),
    },
    {
      icon: CheckCircle2,
      label: "Completado",
      value: (
        <span className="tabular-nums">
          {acuerdo.fecha_completado
            ? format(new Date(acuerdo.fecha_completado), "dd MMM yyyy", { locale: es })
            : "—"}
        </span>
      ),
    },
    { icon: FileText, label: "Proyecto", value: acuerdo.proyecto || "—" },
    { icon: Building2, label: "Unidad de negocio", value: acuerdo.unidad_negocio?.name || "—" },
  ];

  return (
    <div className={cn(GESTION_SURFACE, "mx-auto max-w-5xl space-y-4")}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Volver a acuerdos"
            onClick={() => navigate("/gestion/acuerdos")}
            className={cn(GESTION_BUTTON_GHOST, "mt-0.5 h-8 w-8 shrink-0")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-md border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-slate-400 tabular-nums">
                {acuerdo.folio}
              </code>
              <Badge
                variant="outline"
                className={cn(
                  "h-5 px-2 text-[10px] font-medium",
                  PRIORIDAD_CLASS[acuerdo.prioridad] || GESTION_BADGE_NEUTRAL,
                )}
              >
                {prioConfig.label}
              </Badge>
              <Badge
                variant="outline"
                className={cn(
                  "h-5 px-2 text-[10px] font-medium",
                  ESTADO_CLASS[acuerdo.estado] || GESTION_BADGE_NEUTRAL,
                )}
              >
                {estadoConfig.label}
              </Badge>
              {isVencido && (
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 gap-1 px-2 text-[10px] font-medium",
                    GESTION_BADGE_DANGER,
                  )}
                >
                  <AlertTriangle className="h-3 w-3" /> Vencido
                </Badge>
              )}
            </div>
            <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-slate-50">
              {acuerdo.titulo}
            </h1>
            {acuerdo.descripcion && (
              <p className="mt-1.5 max-w-3xl whitespace-pre-wrap text-xs leading-relaxed text-slate-400">
                {acuerdo.descripcion}
              </p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:pl-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}/editar`)}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <Edit className="h-3.5 w-3.5" /> Editar
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDeleteOpen(true)}
            className="gap-1.5 border-rose-500/20 bg-transparent text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
          >
            <Trash2 className="h-3.5 w-3.5" /> Eliminar
          </Button>
        </div>
      </div>

      <div className={cn(GESTION_CARD, "space-y-4 p-4")}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
          {metaItems.map((item) => (
            <div key={item.label} className="flex items-start gap-2">
              <item.icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">
                  {item.label}
                </p>
                <div className="mt-0.5 text-xs font-medium text-slate-200">{item.value}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-white/[0.06] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-300">
              Avance:{" "}
              <span className="text-sm font-semibold text-slate-100 tabular-nums">
                {acuerdo.porcentaje_avance}%
              </span>
            </p>
            <div className="flex items-center gap-1.5">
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
                  className={cn(GESTION_BUTTON_OUTLINE, "h-7 px-2 text-[11px] tabular-nums")}
                >
                  {pct}%
                </Button>
              ))}
            </div>
          </div>
          <div className={cn(GESTION_PROGRESS_TRACK, "mt-2 h-1.5")}>
            <div
              className={cn(
                GESTION_PROGRESS_BAR,
                acuerdo.porcentaje_avance === 100 ? "bg-emerald-500" : "bg-indigo-500",
              )}
              style={{ width: `${Math.min(acuerdo.porcentaje_avance, 100)}%` }}
            />
          </div>
        </div>

        {acuerdo.observaciones && (
          <div className="border-t border-white/[0.06] pt-4">
            <p className="text-[10px] uppercase tracking-wider text-slate-500">Observaciones</p>
            <p className="mt-1 whitespace-pre-wrap text-xs text-slate-300">
              {acuerdo.observaciones}
            </p>
          </div>
        )}
      </div>

      <div className={cn(GESTION_CARD, "flex flex-wrap items-center gap-3 p-3.5")}>
        <div className="mr-auto">
          <p className="text-xs font-medium text-slate-300">Cambiar estado</p>
          <p className="text-[11px] text-slate-500">Actualiza el seguimiento del acuerdo.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {estadoActions.map((action) => (
            <Button
              key={action.estado}
              variant="outline"
              size="sm"
              onClick={() => estadoMutation.mutate(action.estado)}
              disabled={acuerdo.estado === action.estado || estadoMutation.isPending}
              className={cn(
                GESTION_BUTTON_OUTLINE,
                "h-7 px-2.5 text-[11px]",
                acuerdo.estado === action.estado &&
                  "border-indigo-500/40 bg-indigo-500/10 text-indigo-200",
              )}
            >
              {action.label}
            </Button>
          ))}
        </div>
      </div>

      <div className={cn(GESTION_CARD, "flex flex-wrap items-center gap-3 p-3.5")}>
        <div className="mr-auto">
          <p className="text-xs font-medium text-slate-300">Integraciones</p>
          <p className="text-[11px] text-slate-500">Vincula este acuerdo con otros módulos.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <Ticket className="h-3.5 w-3.5" /> Crear Ticket
          </Button>
          <Button
            variant="outline"
            size="sm"
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <ShoppingCart className="h-3.5 w-3.5" /> Solicitud de Compra
          </Button>
        </div>
      </div>

      {acuerdo.participantes && acuerdo.participantes.length > 0 && (
        <div className={cn(GESTION_CARD, "p-4")}>
          <h2 className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Participantes <span className="tabular-nums">({acuerdo.participantes.length})</span>
          </h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {acuerdo.participantes.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] py-0.5 pl-1 pr-2.5"
              >
                <Avatar className="h-5 w-5">
                  <AvatarFallback className="bg-white/[0.08] text-[9px] text-slate-300">
                    {getInitials(p.profile?.full_name)}
                  </AvatarFallback>
                </Avatar>
                <span className="text-[11px] text-slate-300">
                  {p.profile?.full_name || "Usuario"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {acuerdo.relaciones && acuerdo.relaciones.length > 0 && (
        <div className={cn(GESTION_CARD, "p-4")}>
          <h2 className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Relaciones <span className="tabular-nums">({acuerdo.relaciones.length})</span>
          </h2>
          <div className="mt-3 space-y-1.5">
            {acuerdo.relaciones.map((r) => (
              <div key={r.id} className="flex items-center gap-2 text-xs">
                <LinkIcon className="h-3.5 w-3.5 text-slate-500" />
                <Badge
                  variant="outline"
                  className="h-5 border-white/10 bg-white/[0.06] px-1.5 text-[10px] text-slate-300"
                >
                  {r.entidad_tipo}
                </Badge>
                <code className="truncate text-[11px] text-slate-500 tabular-nums">
                  {r.entidad_id}
                </code>
              </div>
            ))}
          </div>
        </div>
      )}

      <Tabs defaultValue="comentarios" className="space-y-3">
        <TabsList className={GESTION_TABS_LIST}>
          <TabsTrigger value="comentarios" className={GESTION_TAB_TRIGGER}>
            Comentarios{" "}
            <span className="tabular-nums">({acuerdo.comentarios?.length || 0})</span>
          </TabsTrigger>
          <TabsTrigger value="timeline" className={GESTION_TAB_TRIGGER}>
            Historial <span className="tabular-nums">({acuerdo.historial?.length || 0})</span>
          </TabsTrigger>
          <TabsTrigger value="adjuntos" className={GESTION_TAB_TRIGGER}>
            Adjuntos <span className="tabular-nums">({acuerdo.adjuntos?.length || 0})</span>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="comentarios" className="mt-0">
          <div className={cn(GESTION_CARD, "p-4")}>
            <AcuerdoComments acuerdoId={acuerdo.id} comentarios={acuerdo.comentarios || []} />
          </div>
        </TabsContent>
        <TabsContent value="timeline" className="mt-0">
          <div className={cn(GESTION_CARD, "p-4")}>
            <AcuerdoTimeline historial={acuerdo.historial || []} />
          </div>
        </TabsContent>
        <TabsContent value="adjuntos" className="mt-0">
          <div className={cn(GESTION_CARD, "p-4")}>
            {!acuerdo.adjuntos || acuerdo.adjuntos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-slate-500">
                Sin adjuntos
              </div>
            ) : (
              <div className="space-y-1.5">
                {acuerdo.adjuntos.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-slate-500" />
                      <span className="truncate text-xs text-slate-200">{a.nombre_archivo}</span>
                      <span className="shrink-0 text-[10px] text-slate-500 tabular-nums">
                        ({a.tamano_bytes ? Math.round(a.tamano_bytes / 1024) : 0} KB)
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      asChild
                      className={cn(GESTION_BUTTON_GHOST, "h-7 px-2 text-[11px]")}
                    >
                      <a href={a.url} target="_blank" rel="noopener noreferrer">
                        Ver
                      </a>
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-100">¿Eliminar acuerdo?</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Esta acción no se puede deshacer. Se eliminará el acuerdo &quot;{acuerdo.titulo}
              &quot; junto con su seguimiento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={cn(GESTION_BUTTON_OUTLINE, "sm:mt-0")}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
              className="gap-1.5 bg-rose-600 text-white hover:bg-rose-500"
            >
              {deleteMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

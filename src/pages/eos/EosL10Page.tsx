import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  ListTodo,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { L10ResumenIaDialog } from "@/components/eos/L10ResumenIaDialog";
import { EosTabs } from "@/components/eos/EosTabs";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { eosIssueService } from "@/services/eosIssueService";
import { listarPerfilesEos } from "@/services/eosCommon";
import { eosService } from "@/services/eosService";
import type { MeetingActionItem, MeetingMinute } from "@/types/meetings";
import type { EosIssue, EosPerfil } from "@/types/eos";
import {
  ETIQUETAS_ESTADO_ISSUE,
  ETIQUETAS_PRIORIDAD_ISSUE,
  ORDEN_PRIORIDAD_ISSUE,
  formatearFechaCorta,
  formatearFechaHora,
  formatearFechaISO,
  proximaFechaISO,
  sumarDias,
} from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_FOOTER,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
  GESTION_EMPTY,
  GESTION_PANEL,
  GESTION_PROGRESS_BAR,
  GESTION_PROGRESS_TRACK,
  GESTION_SURFACE,
  GESTION_TABS_LIST,
  GESTION_TAB_TRIGGER,
} from "@/components/gestion/gestionStyles";

interface BloqueL10 {
  key: string;
  title: string;
  description?: string | null;
  duration_minutes: number;
}

const BLOQUES_L10_DEFAULT: { title: string; duration_minutes: number }[] = [
  { title: "Segue (buenas noticias)", duration_minutes: 5 },
  { title: "Scorecard", duration_minutes: 5 },
  { title: "Rocks", duration_minutes: 5 },
  { title: "Headlines", duration_minutes: 5 },
  { title: "Issues List + IDS", duration_minutes: 60 },
  { title: "To-Dos", duration_minutes: 5 },
  { title: "Concluir", duration_minutes: 5 },
];

const ESTADO_TO_DO_LABEL: Record<MeetingActionItem["status"], string> = {
  pendiente: "Pendiente",
  en_progreso: "En progreso",
  completada: "Completada",
  cancelada: "Cancelada",
};

const ESTADO_MINUTA_LABEL: Record<MeetingMinute["status"], string> = {
  borrador: "Borrador",
  publicada: "Publicada",
  firmada: "Firmada",
};

const ESTADO_MINUTA_CLASS: Record<MeetingMinute["status"], string> = {
  borrador: GESTION_BADGE_NEUTRAL,
  publicada: GESTION_BADGE_INFO,
  firmada: GESTION_BADGE_SUCCESS,
};

const ESTADO_TO_DO_CLASS: Record<MeetingActionItem["status"], string> = {
  pendiente: GESTION_BADGE_NEUTRAL,
  en_progreso: GESTION_BADGE_INFO,
  completada: GESTION_BADGE_SUCCESS,
  cancelada: GESTION_BADGE_DANGER,
};

function formatearSegundos(segundos: number): string {
  const minutos = Math.floor(segundos / 60);
  const restantes = segundos % 60;
  return `${String(minutos).padStart(2, "0")}:${String(restantes).padStart(2, "0")}`;
}

function formatearFechaHoyRelativa(fecha: string): string {
  const hoy = formatearFechaISO(new Date());
  if (fecha === hoy) return "Hoy (lunes)";
  if (fecha === sumarDias(hoy, 1)) return "Mañana (lunes)";
  return formatearFechaCorta(fecha);
}

export default function EosL10Page() {
  const { id } = useParams<{ id?: string }>();
  if (id) return <L10Sesion id={id} />;
  return <L10Lista />;
}

function L10Lista() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const proxima = proximaFechaISO(new Date());

  const {
    data: minutas = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["eos-l10-minutas"],
    queryFn: async () => {
      const minutas = await meetingMinutesService.fetchInternalL10();
      return minutas.filter(
        (minuta) => minuta.meeting_type === "l10" && minuta.meeting_scope === "internal",
      );
    },
  });

  const crearMutation = useMutation({
    mutationFn: () => eosService.crearMinutaL10(proxima),
    onSuccess: (nuevaId) => {
      queryClient.invalidateQueries({ queryKey: ["eos-l10-minutas"] });
      queryClient.invalidateQueries({ queryKey: ["meeting-minutes"] });
      toast.success("L10 creada correctamente");
      navigate(`/gestion/eos/l10/${nuevaId}`);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo crear la L10: ${err.message}`);
    },
  });

  const ahora = Date.now();
  const pasadas = minutas
    .filter((minuta) => new Date(minuta.date).getTime() <= ahora)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const programadas = minutas
    .filter((minuta) => new Date(minuta.date).getTime() > ahora)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  const renderMinuta = (minuta: MeetingMinute) => (
    <div
      key={minuta.id}
      className="flex flex-col gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 space-y-1">
        <p className="break-words text-xs font-medium text-slate-200">{minuta.title}</p>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span className="tabular-nums">{formatearFechaHora(minuta.date)}</span>
          <Badge
            variant="outline"
            className={cn(
              "h-5 px-2 text-[10px] font-medium",
              ESTADO_MINUTA_CLASS[minuta.status],
            )}
          >
            {ESTADO_MINUTA_LABEL[minuta.status]}
          </Badge>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => navigate(`/gestion/minutas/${minuta.id}`)}
          className={cn(GESTION_BUTTON_OUTLINE, "h-8")}
        >
          Ver minuta
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => navigate(`/gestion/eos/l10/${minuta.id}`)}
          className={cn(GESTION_BUTTON_PRIMARY, "h-8 gap-1.5")}
        >
          <Play className="h-3.5 w-3.5" />
          Abrir L10
        </Button>
      </div>
    </div>
  );

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Reuniones L10</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Reunión semanal Level 10 con agenda de 7 bloques y cronómetro por bloque.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
            Actualizar
          </Button>
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              disabled={crearMutation.isPending}
              onClick={() => crearMutation.mutate()}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              {crearMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Nueva L10
            </Button>
          )}
        </div>
      </div>

      <EosTabs />

      <div className={cn(GESTION_CARD, "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between")}>
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-500/20 bg-indigo-500/10">
            <Calendar className="h-4 w-4 text-indigo-300" />
          </div>
          <div>
            <p className="text-[11px] text-slate-400">Próxima L10</p>
            <p className="text-xs font-medium text-slate-200 tabular-nums">
              {formatearFechaHora(`${proxima}T16:00:00.000Z`)} ·{" "}
              {formatearFechaHoyRelativa(proxima)}
            </p>
          </div>
        </div>
        <Badge
          variant="outline"
          className={cn("h-5 w-fit px-2 text-[10px] font-medium", GESTION_BADGE_NEUTRAL)}
        >
          Agenda estándar de 90 min
        </Badge>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          No se pudieron cargar las L10: {(error as Error).message}
        </div>
      )}

      {isLoading ? (
        <div className={cn(GESTION_CARD, "flex items-center gap-2 p-6 text-xs text-slate-400")}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Cargando L10...
        </div>
      ) : (
        <Tabs defaultValue={programadas.length > 0 ? "programadas" : "pasadas"} className="space-y-3">
          <TabsList className={GESTION_TABS_LIST}>
            <TabsTrigger value="programadas" className={GESTION_TAB_TRIGGER}>
              Programadas <span className="tabular-nums">({programadas.length})</span>
            </TabsTrigger>
            <TabsTrigger value="pasadas" className={GESTION_TAB_TRIGGER}>
              Pasadas <span className="tabular-nums">({pasadas.length})</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="programadas" className="mt-0">
            {programadas.length === 0 ? (
              <div className={GESTION_EMPTY}>
                <Calendar className="h-7 w-7 text-slate-500" />
                <p className="text-xs text-slate-400">No hay L10 programadas.</p>
              </div>
            ) : (
              <div className="space-y-2">{programadas.map(renderMinuta)}</div>
            )}
          </TabsContent>

          <TabsContent value="pasadas" className="mt-0">
            {pasadas.length === 0 ? (
              <div className={GESTION_EMPTY}>
                <p className="text-xs text-slate-400">
                  Aún no hay L10 pasadas. Crea la primera con «Nueva L10».
                </p>
              </div>
            ) : (
              <div className="space-y-2">{pasadas.map(renderMinuta)}</div>
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function L10Sesion({ id }: { id: string }) {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [indiceActual, setIndiceActual] = useState(0);
  const [segundosRestantes, setSegundosRestantes] = useState(0);
  const [corriendo, setCorriendo] = useState(true);
  const [issueDetalle, setIssueDetalle] = useState<EosIssue | null>(null);
  const [resumenIaAbierto, setResumenIaAbierto] = useState(false);

  const {
    data: meeting,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["meeting-minute", id],
    queryFn: () => meetingMinutesService.fetchById(id),
    enabled: Boolean(id),
  });

  const { data: issues = [] } = useQuery({
    queryKey: ["eos-issues"],
    queryFn: () => eosIssueService.fetchIssues(),
  });

  const { data: perfiles = [] } = useQuery({
    queryKey: ["eos-perfiles"],
    queryFn: listarPerfilesEos,
  });

  const actionMutation = useMutation({
    mutationFn: (variables: { itemId: string; status: MeetingActionItem["status"] }) =>
      meetingMinutesService.updateActionItemStatus(variables.itemId, variables.status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["meeting-minute", id] });
      toast.success("To-Do actualizado");
    },
    onError: (err: Error) => {
      toast.error(`No se pudo actualizar el To-Do: ${err.message}`);
    },
  });

  const bloques = useMemo<BloqueL10[]>(() => {
    if (!meeting) return [];
    const agenda = (meeting.agenda_items ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order);
    if (agenda.length > 0) {
      return agenda.map((item) => ({
        key: item.id,
        title: item.title,
        description: item.description,
        duration_minutes: item.duration_minutes ?? 5,
      }));
    }
    const plantilla = meeting.template?.default_agenda ?? BLOQUES_L10_DEFAULT;
    return plantilla.map((item, index) => ({
      key: `plantilla-${index}`,
      title: item.title,
      duration_minutes: item.duration_minutes ?? 5,
    }));
  }, [meeting]);

  useEffect(() => {
    if (bloques.length === 0) return;
    const duracion = bloques[indiceActual]?.duration_minutes ?? 5;
    setSegundosRestantes(duracion * 60);
    setCorriendo(true);
  }, [bloques, indiceActual]);

  useEffect(() => {
    if (!corriendo) return;
    const intervalo = window.setInterval(() => {
      setSegundosRestantes((previo) => (previo > 0 ? previo - 1 : 0));
    }, 1000);
    return () => window.clearInterval(intervalo);
  }, [corriendo]);

  useEffect(() => {
    if (segundosRestantes === 0 && corriendo && bloques.length > 0) {
      setCorriendo(false);
    }
  }, [segundosRestantes, corriendo, bloques.length]);

  const nombresPorId = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const perfil of perfiles as EosPerfil[]) {
      mapa.set(perfil.id, perfil.full_name || perfil.username);
    }
    return mapa;
  }, [perfiles]);

  const issuesAbiertos = useMemo(() => {
    return issues
      .filter((issue) => issue.estado !== "resuelto" && issue.estado !== "descartado")
      .slice()
      .sort((a, b) => {
        const ordenPrioridad =
          ORDEN_PRIORIDAD_ISSUE[a.prioridad] - ORDEN_PRIORIDAD_ISSUE[b.prioridad];
        if (ordenPrioridad !== 0) return ordenPrioridad;
        return b.created_at.localeCompare(a.created_at);
      });
  }, [issues]);

  if (isLoading) {
    return (
      <div className={GESTION_SURFACE}>
        <div className={cn(GESTION_CARD, "flex items-center gap-2 p-6 text-xs text-slate-400")}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Cargando L10...
        </div>
      </div>
    );
  }

  const esL10Interna =
    meeting?.meeting_type === "l10" && meeting?.meeting_scope === "internal";

  if (error || !meeting || !esL10Interna) {
    return (
      <div className={GESTION_SURFACE}>
        <div className={GESTION_EMPTY}>
          <AlertCircle className="h-8 w-8 text-rose-400" />
          <p className="text-sm font-medium text-slate-200">
            {meeting && !esL10Interna
              ? "Esta minuta no pertenece a una reunión L10 interna."
              : "No se encontró la L10 solicitada."}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/gestion/eos/l10")}
            className={cn(GESTION_BUTTON_OUTLINE, "mt-1 gap-1.5")}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a L10
          </Button>
        </div>
      </div>
    );
  }

  const bloqueActual = bloques[indiceActual];
  const duracionActual = (bloqueActual?.duration_minutes ?? 5) * 60;
  const porcentaje = duracionActual > 0 ? (segundosRestantes / duracionActual) * 100 : 0;
  const tituloBloque = bloqueActual?.title.toLowerCase() ?? "";
  const bloqueIssuesActivo = tituloBloque.includes("issue");
  const bloqueToDosActivo = tituloBloque.includes("todo") || tituloBloque.includes("to-do");
  const toDos = meeting.action_items ?? [];

  const irASiguienteBloque = () => {
    if (indiceActual < bloques.length - 1) {
      setIndiceActual((indice) => indice + 1);
    } else {
      navigate(`/gestion/minutas/${id}`);
    }
  };

  const reiniciarBloque = () => {
    setSegundosRestantes(duracionActual);
    setCorriendo(true);
  };

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Volver a L10"
            className={cn(GESTION_BUTTON_GHOST, "mt-0.5 h-8 w-8 shrink-0")}
            onClick={() => navigate("/gestion/eos/l10")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold tracking-tight text-slate-50">
              {meeting.title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="tabular-nums">{formatearFechaHora(meeting.date)}</span>
              <Badge
                variant="outline"
                className={cn(
                  "h-5 px-2 text-[10px] font-medium",
                  ESTADO_MINUTA_CLASS[meeting.status],
                )}
              >
                {ESTADO_MINUTA_LABEL[meeting.status]}
              </Badge>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setResumenIaAbierto(true)}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Resumen con IA
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate(`/gestion/minutas/${id}`)}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            Ver minuta
          </Button>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate(`/gestion/minutas/${id}/editar`)}
              className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
            >
              Editar minuta
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <div className={cn(GESTION_CARD, "h-fit")}>
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
            <h2 className="text-xs font-medium text-slate-300">Agenda</h2>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {bloques.length} bloques
            </span>
          </div>
          <div className="space-y-1 p-2">
            {bloques.map((bloque, indice) => {
              const activo = indice === indiceActual;
              const completado = indice < indiceActual;
              return (
                <button
                  key={bloque.key}
                  type="button"
                  onClick={() => setIndiceActual(indice)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                    activo
                      ? "border-indigo-500/30 bg-indigo-500/10 text-slate-100"
                      : "border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
                  )}
                >
                  {completado ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-medium tabular-nums",
                        activo
                          ? "bg-indigo-600 text-white"
                          : "bg-white/[0.06] text-slate-500",
                      )}
                    >
                      {indice + 1}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium">{bloque.title}</span>
                  <span className="shrink-0 text-[10px] text-slate-500 tabular-nums">
                    {bloque.duration_minutes} min
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className={GESTION_CARD}>
            <div className="border-b border-white/[0.06] px-4 py-3">
              <h2 className="text-xs font-medium text-slate-300">
                Bloque {indiceActual + 1} de {bloques.length}: {bloqueActual?.title}
              </h2>
            </div>
            <div className="space-y-4 p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-indigo-300" />
                  <span className="font-mono text-4xl font-semibold tracking-tight text-slate-100 tabular-nums">
                    {formatearSegundos(segundosRestantes)}
                  </span>
                </div>
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 px-2 text-[10px] font-medium",
                    segundosRestantes === 0
                      ? GESTION_BADGE_DANGER
                      : corriendo
                        ? GESTION_BADGE_INFO
                        : GESTION_BADGE_NEUTRAL,
                  )}
                >
                  {segundosRestantes === 0
                    ? "Tiempo agotado"
                    : corriendo
                      ? "En curso"
                      : "Pausado"}
                </Badge>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  Duración: {bloqueActual?.duration_minutes ?? 5} min
                </span>
              </div>

              <div className={GESTION_PROGRESS_TRACK}>
                <div
                  className={cn(
                    GESTION_PROGRESS_BAR,
                    segundosRestantes === 0 ? "bg-rose-500" : "bg-indigo-500",
                  )}
                  style={{ width: `${Math.min(Math.max(porcentaje, 0), 100)}%` }}
                />
              </div>

              {bloqueActual?.description && (
                <p className="whitespace-pre-line text-xs leading-relaxed text-slate-400">
                  {bloqueActual.description}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={segundosRestantes === 0}
                  onClick={() => setCorriendo((previo) => !previo)}
                  className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
                >
                  {corriendo ? (
                    <Pause className="h-3.5 w-3.5" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {corriendo ? "Pausar" : "Iniciar"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={reiniciarBloque}
                  className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reiniciar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={irASiguienteBloque}
                  className={cn(GESTION_BUTTON_PRIMARY, "ml-auto gap-1.5")}
                >
                  {indiceActual === bloques.length - 1 ? "Finalizar L10" : "Siguiente bloque"}
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <div
            className={cn(
              GESTION_CARD,
              bloqueIssuesActivo && "border-indigo-500/30",
            )}
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <h2 className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <AlertCircle className="h-3.5 w-3.5 text-slate-500" />
                Issues abiertos
              </h2>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {issuesAbiertos.length}
              </span>
            </div>
            <div className="p-3">
              {issuesAbiertos.length === 0 ? (
                <p className="px-1 py-3 text-xs text-slate-500">No hay Issues abiertos.</p>
              ) : (
                <div className="space-y-1.5">
                  {issuesAbiertos.map((issue) => (
                    <div
                      key={issue.id}
                      className={cn(
                        GESTION_PANEL,
                        "flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:justify-between",
                      )}
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="break-words text-xs font-medium text-slate-200">
                          {issue.titulo}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <Badge
                            variant="outline"
                            className="h-5 border-white/10 bg-white/[0.06] px-2 text-[10px] font-medium text-slate-300"
                          >
                            {ETIQUETAS_PRIORIDAD_ISSUE[issue.prioridad]}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="h-5 border-white/10 bg-white/[0.06] px-2 text-[10px] font-medium text-slate-300"
                          >
                            {ETIQUETAS_ESTADO_ISSUE[issue.estado]}
                          </Badge>
                          <span>
                            {issue.owner_id
                              ? nombresPorId.get(issue.owner_id) || "Usuario"
                              : "Sin asignar"}
                          </span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setIssueDetalle(issue)}
                        className={cn(GESTION_BUTTON_OUTLINE, "h-7 shrink-0 px-2.5 text-[11px]")}
                      >
                        Ver detalle
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div
            className={cn(
              GESTION_CARD,
              bloqueToDosActivo && "border-indigo-500/30",
            )}
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <h2 className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <ListTodo className="h-3.5 w-3.5 text-slate-500" />
                To-Dos
              </h2>
              <span className="text-[11px] text-slate-500 tabular-nums">{toDos.length}</span>
            </div>
            <div className="p-3">
              {toDos.length === 0 ? (
                <p className="px-1 py-3 text-xs text-slate-500">
                  Esta minuta no tiene To-Dos registrados.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {toDos.map((item) => {
                    const completada = item.status === "completada";
                    const actualizando =
                      actionMutation.isPending && actionMutation.variables?.itemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className={cn(GESTION_PANEL, "flex items-start gap-2.5 p-2.5")}
                      >
                        <Checkbox
                          checked={completada}
                          disabled={!isAdmin || completada || actualizando}
                          onCheckedChange={(valor) => {
                            if (valor === true && !completada) {
                              actionMutation.mutate({ itemId: item.id, status: "completada" });
                            }
                          }}
                          aria-label={`Marcar To-Do como completado: ${item.description}`}
                          className="mt-0.5 border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p
                            className={cn(
                              "break-words text-xs font-medium text-slate-200",
                              completada && "text-slate-500 line-through",
                            )}
                          >
                            {item.description}
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                            <span>
                              Responsable:{" "}
                              {item.assigned_to
                                ? nombresPorId.get(item.assigned_to) || "Usuario"
                                : item.guest_assigned_to || "Sin asignar"}
                            </span>
                            <span className="tabular-nums">
                              Fecha límite:{" "}
                              {item.deadline ? formatearFechaCorta(item.deadline) : "—"}
                            </span>
                          </div>
                        </div>
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 shrink-0 px-2 text-[10px] font-medium",
                            ESTADO_TO_DO_CLASS[item.status],
                          )}
                        >
                          {ESTADO_TO_DO_LABEL[item.status]}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <Dialog
        open={Boolean(issueDetalle)}
        onOpenChange={(abierto) => {
          if (!abierto) setIssueDetalle(null);
        }}
      >
        <DialogContent className={GESTION_DIALOG_CONTENT}>
          <DialogHeader className={GESTION_DIALOG_HEADER}>
            <DialogTitle className={GESTION_DIALOG_TITLE}>{issueDetalle?.titulo}</DialogTitle>
            <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
              Detalle del Issue
            </DialogDescription>
          </DialogHeader>
          {issueDetalle && (
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-xs">
              <div className="flex flex-wrap gap-1.5">
                <Badge
                  variant="outline"
                  className="h-5 border-white/10 bg-white/[0.06] px-2 text-[10px] font-medium text-slate-300"
                >
                  {ETIQUETAS_PRIORIDAD_ISSUE[issueDetalle.prioridad]}
                </Badge>
                <Badge
                  variant="outline"
                  className="h-5 border-white/10 bg-white/[0.06] px-2 text-[10px] font-medium text-slate-300"
                >
                  {ETIQUETAS_ESTADO_ISSUE[issueDetalle.estado]}
                </Badge>
              </div>
              <p className="whitespace-pre-line leading-relaxed text-slate-400">
                {issueDetalle.descripcion || "Sin descripción."}
              </p>
              <div className="grid gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 sm:grid-cols-2">
                <p className="text-slate-400">
                  <span className="font-medium text-slate-300">Responsable:</span>{" "}
                  {issueDetalle.owner_id
                    ? nombresPorId.get(issueDetalle.owner_id) || "Usuario"
                    : "Sin asignar"}
                </p>
                <p className="text-slate-400">
                  <span className="font-medium text-slate-300">Identificado:</span>{" "}
                  <span className="tabular-nums">
                    {formatearFechaCorta(issueDetalle.fecha_identificacion)}
                  </span>
                </p>
                {issueDetalle.fecha_resolucion && (
                  <p className="text-slate-400">
                    <span className="font-medium text-slate-300">Resuelto:</span>{" "}
                    <span className="tabular-nums">
                      {formatearFechaCorta(issueDetalle.fecha_resolucion)}
                    </span>
                  </p>
                )}
              </div>
              {issueDetalle.causa_raiz && (
                <p className="text-slate-400">
                  <span className="font-medium text-slate-300">Causa raíz:</span>{" "}
                  {issueDetalle.causa_raiz}
                </p>
              )}
              {issueDetalle.resolucion && (
                <p className="text-slate-400">
                  <span className="font-medium text-slate-300">Resolución:</span>{" "}
                  {issueDetalle.resolucion}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                {issueDetalle.ticket_id && (
                  <Link
                    to={`/helpdesk/tickets/${issueDetalle.ticket_id}`}
                    className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 hover:underline"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    Ver ticket
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
                {issueDetalle.acuerdo_id && (
                  <Link
                    to={`/gestion/acuerdos/${issueDetalle.acuerdo_id}`}
                    className="inline-flex items-center gap-1 text-indigo-400 hover:text-indigo-300 hover:underline"
                  >
                    Ver acuerdo
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          )}
          <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate("/gestion/eos/issues")}
              className={GESTION_BUTTON_OUTLINE}
            >
              Ir a Issues
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIssueDetalle(null)}
              className={GESTION_BUTTON_PRIMARY}
            >
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <L10ResumenIaDialog
        open={resumenIaAbierto}
        onOpenChange={setResumenIaAbierto}
        minutaId={id}
      />
    </div>
  );
}

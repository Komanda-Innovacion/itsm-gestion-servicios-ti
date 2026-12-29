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
  RotateCcw,
  Sparkles,
  Ticket,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { L10ResumenIaDialog } from "@/components/eos/L10ResumenIaDialog";
import { meetingMinutesService } from "@/services/meetingMinutesService";
import { eosIssueService } from "@/services/eosIssueService";
import { listarPerfilesEos } from "@/services/eosCommon";
import { eosService, NOMBRE_PLANTILLA_L10 } from "@/services/eosService";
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
  } = useQuery({
    queryKey: ["eos-l10-minutas"],
    queryFn: async () => {
      const todas = await meetingMinutesService.fetchAll();
      return todas.filter((minuta) => minuta.template?.name === NOMBRE_PLANTILLA_L10);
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
    <Card key={minuta.id}>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="font-medium break-words">{minuta.title}</p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>{formatearFechaHora(minuta.date)}</span>
            <Badge variant="outline">{ESTADO_MINUTA_LABEL[minuta.status]}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => navigate(`/gestion/minutas/${minuta.id}`)}
          >
            Ver minuta
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => navigate(`/gestion/eos/l10/${minuta.id}`)}
          >
            <Play className="mr-2 h-4 w-4" />
            Abrir L10
          </Button>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="type-page-title">L10 (EOS)</h1>
          <p className="text-muted-foreground">
            Reunión semanal Level 10 con agenda de 7 bloques y cronómetro por bloque.
          </p>
        </div>
        {isAdmin && (
          <Button
            type="button"
            disabled={crearMutation.isPending}
            onClick={() => crearMutation.mutate()}
          >
            {crearMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-2 h-4 w-4" />
            )}
            Nueva L10
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5 text-primary" />
            <div>
              <p className="text-sm text-muted-foreground">Próxima L10</p>
              <p className="font-medium">
                {formatearFechaHora(`${proxima}T16:00:00.000Z`)} ·{" "}
                {formatearFechaHoyRelativa(proxima)}
              </p>
            </div>
          </div>
          <Badge variant="outline">Agenda estándar de 90 min</Badge>
        </CardContent>
      </Card>

      {error && (
        <Card className="border-destructive">
          <CardContent className="p-4 text-sm text-destructive">
            No se pudieron cargar las L10: {(error as Error).message}
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando L10...
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {programadas.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-semibold">L10 programadas</h2>
              {programadas.map(renderMinuta)}
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-lg font-semibold">L10 pasadas</h2>
            {pasadas.length === 0 ? (
              <Card>
                <CardContent className="p-6 text-sm text-muted-foreground">
                  Aún no hay L10 pasadas. Crea la primera con el botón «Nueva L10».
                </CardContent>
              </Card>
            ) : (
              pasadas.map(renderMinuta)
            )}
          </section>
        </div>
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
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando L10...
        </CardContent>
      </Card>
    );
  }

  if (error || !meeting) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 p-8 text-center">
          <AlertCircle className="h-10 w-10 text-destructive" />
          <p className="font-medium">No se encontró la L10 solicitada.</p>
          <Button variant="outline" onClick={() => navigate("/gestion/eos/l10")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a L10
          </Button>
        </CardContent>
      </Card>
    );
  }

  const bloqueActual = bloques[indiceActual];
  const duracionActual = (bloqueActual?.duration_minutes ?? 5) * 60;
  const porcentaje = duracionActual > 0 ? (segundosRestantes / duracionActual) * 100 : 0;
  const tituloBloque = bloqueActual?.title.toLowerCase() ?? "";
  const bloqueIssuesActivo = tituloBloque.includes("issue");
  const bloqueToDosActivo = tituloBloque.includes("to-do") || tituloBloque.includes("todo");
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2"
            onClick={() => navigate("/gestion/eos/l10")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Volver a L10
          </Button>
          <h1 className="type-page-title">{meeting.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>{formatearFechaHora(meeting.date)}</span>
            <Badge variant="outline">{ESTADO_MINUTA_LABEL[meeting.status]}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setResumenIaAbierto(true)}>
            <Sparkles className="mr-2 h-4 w-4" />
            Resumen con IA
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate(`/gestion/minutas/${id}`)}>
            Ver minuta completa
          </Button>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(`/gestion/minutas/${id}/editar`)}
            >
              Editar minuta
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Agenda · {bloques.length} bloques</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {bloques.map((bloque, indice) => {
              const activo = indice === indiceActual;
              const completado = indice < indiceActual;
              return (
                <button
                  key={bloque.key}
                  type="button"
                  onClick={() => setIndiceActual(indice)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-md border p-3 text-left text-sm transition-colors",
                    activo
                      ? "border-primary bg-primary/10"
                      : "border-border hover:bg-muted/60",
                  )}
                >
                  {completado ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" />
                  ) : (
                    <span
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-medium",
                        activo
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {indice + 1}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium">{bloque.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {bloque.duration_minutes} min
                  </span>
                </button>
              );
            })}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Bloque {indiceActual + 1} de {bloques.length}: {bloqueActual?.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <Clock className="h-6 w-6 text-primary" />
                  <span className="font-mono text-4xl font-semibold tabular-nums">
                    {formatearSegundos(segundosRestantes)}
                  </span>
                </div>
                <Badge
                  variant={
                    segundosRestantes === 0
                      ? "destructive"
                      : corriendo
                        ? "default"
                        : "secondary"
                  }
                >
                  {segundosRestantes === 0
                    ? "Tiempo agotado"
                    : corriendo
                      ? "En curso"
                      : "Pausado"}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  Duración: {bloqueActual?.duration_minutes ?? 5} min
                </span>
              </div>

              <Progress value={porcentaje} />

              {bloqueActual?.description && (
                <p className="whitespace-pre-line text-sm text-muted-foreground">
                  {bloqueActual.description}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={segundosRestantes === 0}
                  onClick={() => setCorriendo((previo) => !previo)}
                >
                  {corriendo ? (
                    <Pause className="mr-2 h-4 w-4" />
                  ) : (
                    <Play className="mr-2 h-4 w-4" />
                  )}
                  {corriendo ? "Pausar" : "Iniciar"}
                </Button>
                <Button type="button" variant="outline" onClick={reiniciarBloque}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Reiniciar
                </Button>
                <Button type="button" onClick={irASiguienteBloque}>
                  {indiceActual === bloques.length - 1 ? "Finalizar L10" : "Siguiente bloque"}
                  <ChevronRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className={cn(bloqueIssuesActivo && "border-primary")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertCircle className="h-4 w-4" />
                Issues abiertos ({issuesAbiertos.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {issuesAbiertos.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay Issues abiertos.</p>
              ) : (
                <div className="space-y-2">
                  {issuesAbiertos.map((issue) => (
                    <div
                      key={issue.id}
                      className="flex flex-col gap-3 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className="font-medium break-words">{issue.titulo}</p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <Badge variant="outline">
                            {ETIQUETAS_PRIORIDAD_ISSUE[issue.prioridad]}
                          </Badge>
                          <Badge variant="secondary">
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
                      >
                        Ver detalle
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className={cn(bloqueToDosActivo && "border-primary")}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ListTodo className="h-4 w-4" />
                To-Dos ({toDos.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {toDos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Esta minuta no tiene To-Dos registrados.
                </p>
              ) : (
                <div className="space-y-2">
                  {toDos.map((item) => {
                    const completada = item.status === "completada";
                    const actualizando =
                      actionMutation.isPending && actionMutation.variables?.itemId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex items-start gap-3 rounded-md border p-3"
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
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p
                            className={cn(
                              "text-sm font-medium break-words",
                              completada && "text-muted-foreground line-through",
                            )}
                          >
                            {item.description}
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span>
                              Responsable:{" "}
                              {item.assigned_to
                                ? nombresPorId.get(item.assigned_to) || "Usuario"
                                : item.guest_assigned_to || "Sin asignar"}
                            </span>
                            <span>
                              Fecha límite:{" "}
                              {item.deadline ? formatearFechaCorta(item.deadline) : "—"}
                            </span>
                          </div>
                        </div>
                        <Badge variant={completada ? "outline" : "secondary"}>
                          {ESTADO_TO_DO_LABEL[item.status]}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog
        open={Boolean(issueDetalle)}
        onOpenChange={(abierto) => {
          if (!abierto) setIssueDetalle(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{issueDetalle?.titulo}</DialogTitle>
            <DialogDescription>Detalle del Issue</DialogDescription>
          </DialogHeader>
          {issueDetalle && (
            <div className="space-y-3 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline">
                  {ETIQUETAS_PRIORIDAD_ISSUE[issueDetalle.prioridad]}
                </Badge>
                <Badge variant="secondary">
                  {ETIQUETAS_ESTADO_ISSUE[issueDetalle.estado]}
                </Badge>
              </div>
              <p className="whitespace-pre-line text-muted-foreground">
                {issueDetalle.descripcion || "Sin descripción."}
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <p>
                  <span className="font-medium">Responsable:</span>{" "}
                  {issueDetalle.owner_id
                    ? nombresPorId.get(issueDetalle.owner_id) || "Usuario"
                    : "Sin asignar"}
                </p>
                <p>
                  <span className="font-medium">Identificado:</span>{" "}
                  {formatearFechaCorta(issueDetalle.fecha_identificacion)}
                </p>
                {issueDetalle.fecha_resolucion && (
                  <p>
                    <span className="font-medium">Resuelto:</span>{" "}
                    {formatearFechaCorta(issueDetalle.fecha_resolucion)}
                  </p>
                )}
              </div>
              {issueDetalle.causa_raiz && (
                <p>
                  <span className="font-medium">Causa raíz:</span> {issueDetalle.causa_raiz}
                </p>
              )}
              {issueDetalle.resolucion && (
                <p>
                  <span className="font-medium">Resolución:</span> {issueDetalle.resolucion}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                {issueDetalle.ticket_id && (
                  <Link
                    to={`/helpdesk/tickets/${issueDetalle.ticket_id}`}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <Ticket className="h-4 w-4" />
                    Ver ticket
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
                {issueDetalle.acuerdo_id && (
                  <Link
                    to={`/gestion/acuerdos/${issueDetalle.acuerdo_id}`}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    Ver acuerdo
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => navigate("/gestion/eos/issues")}>
              Ir a Issues
            </Button>
            <Button type="button" onClick={() => setIssueDetalle(null)}>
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

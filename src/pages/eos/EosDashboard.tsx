import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FileText,
  ListTodo,
  Loader2,
  Plus,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { eosIssueService } from "@/services/eosIssueService";
import { eosRockService } from "@/services/eosRockService";
import { eosScorecardService } from "@/services/eosScorecardService";
import { eosService } from "@/services/eosService";
import { eosDashboardService } from "@/services/eosDashboardService";
import { listarPerfilesEos } from "@/services/eosCommon";
import type { EosIssuePrioridad } from "@/types/eos";
import {
  ETIQUETAS_ESTADO_ISSUE,
  ETIQUETAS_PRIORIDAD_ISSUE,
  calcularPorcentajeRocksVerdes,
  esIssueAbierto,
  formatearFechaCorta,
  formatearFechaHora,
  formatearNumero,
  lunesDeSemana,
  obtenerMetricasEnRojo,
  proximaFechaISO,
  seleccionarIssuesPrioritarios,
  trimestreActual,
} from "@/lib/eos";

const VARIANTE_PRIORIDAD: Record<
  EosIssuePrioridad,
  "secondary" | "default" | "destructive" | "outline"
> = {
  baja: "outline",
  media: "secondary",
  alta: "default",
  critica: "destructive",
};

export default function EosDashboard() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [fechaReferencia] = useState(() => new Date());
  const trimestre = useMemo(() => trimestreActual(fechaReferencia), [fechaReferencia]);
  const semana = useMemo(() => lunesDeSemana(fechaReferencia), [fechaReferencia]);
  const proximaFecha = useMemo(() => proximaFechaISO(fechaReferencia), [fechaReferencia]);

  const rocksQuery = useQuery({
    queryKey: ["eos-dashboard-rocks", trimestre],
    queryFn: () => eosRockService.fetchRocks(trimestre),
  });
  const metricasQuery = useQuery({
    queryKey: ["eos-dashboard-metricas"],
    queryFn: () => eosScorecardService.fetchMetricas(true),
  });
  const semanasQuery = useQuery({
    queryKey: ["eos-dashboard-semanas", semana],
    queryFn: () => eosScorecardService.fetchSemanas([semana]),
  });
  const issuesQuery = useQuery({
    queryKey: ["eos-issues"],
    queryFn: () => eosIssueService.fetchIssues(),
  });
  const todosVencidosQuery = useQuery({
    queryKey: ["eos-dashboard-todos-vencidos"],
    queryFn: () => eosDashboardService.fetchTodosVencidos(),
  });
  const proximaL10Query = useQuery({
    queryKey: ["eos-dashboard-proxima-l10"],
    queryFn: () => eosDashboardService.fetchProximaL10(),
  });
  const perfilesQuery = useQuery({
    queryKey: ["eos-perfiles"],
    queryFn: listarPerfilesEos,
  });

  const crearL10Mutation = useMutation({
    mutationFn: () => eosService.crearMinutaL10(proximaFecha),
    onSuccess: (nuevaId) => {
      queryClient.invalidateQueries({ queryKey: ["eos-l10-minutas"] });
      queryClient.invalidateQueries({ queryKey: ["eos-dashboard-proxima-l10"] });
      queryClient.invalidateQueries({ queryKey: ["meeting-minutes"] });
      toast.success("L10 creada correctamente");
      navigate(`/gestion/eos/l10/${nuevaId}`);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo crear la L10: ${err.message}`);
    },
  });

  const rocks = rocksQuery.data ?? [];
  const metricas = metricasQuery.data ?? [];
  const semanas = semanasQuery.data ?? [];
  const issues = issuesQuery.data ?? [];
  const todosVencidos = todosVencidosQuery.data ?? [];
  const proximaL10 = proximaL10Query.data ?? null;
  const perfiles = perfilesQuery.data;

  const nombresPorId = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const perfil of perfiles ?? []) {
      mapa.set(perfil.id, perfil.full_name || perfil.username);
    }
    return mapa;
  }, [perfiles]);

  const rocksActivos = rocks.filter((rock) => rock.estado !== "cancelado");
  const rocksCompletados = rocksActivos.filter((rock) => rock.estado === "completado").length;
  const rocksEnVerde = calcularPorcentajeRocksVerdes(rocks);
  const rocksEnRiesgo = rocks.filter((rock) => rock.estado === "en_riesgo");
  const metricasEnRojo = obtenerMetricasEnRojo(metricas, semanas, semana);
  const issuesAbiertos = issues.filter(esIssueAbierto);
  const topIssues = seleccionarIssuesPrioritarios(issues, 5);

  const cargando =
    rocksQuery.isLoading ||
    metricasQuery.isLoading ||
    semanasQuery.isLoading ||
    issuesQuery.isLoading ||
    todosVencidosQuery.isLoading ||
    proximaL10Query.isLoading;

  const errores = [
    rocksQuery.error,
    metricasQuery.error,
    semanasQuery.error,
    issuesQuery.error,
    todosVencidosQuery.error,
    proximaL10Query.error,
  ].filter((error): error is Error => Boolean(error));

  const fechaProximaL10 = proximaL10?.fecha ?? `${proximaFecha}T16:00:00.000Z`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="type-page-title">EOS · Dashboard</h1>
          <p className="text-muted-foreground">
            Panorama ejecutivo de Rocks, Scorecard, Issues y la próxima reunión L10.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/gestion/eos/vto">
              <FileText className="mr-2 h-4 w-4" />
              V/TO
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/gestion/eos/scorecard">
              <BarChart3 className="mr-2 h-4 w-4" />
              Scorecard
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/gestion/eos/issues">
              <AlertCircle className="mr-2 h-4 w-4" />
              Issues
            </Link>
          </Button>
          {isAdmin && (
            <Button
              type="button"
              disabled={crearL10Mutation.isPending}
              onClick={() => crearL10Mutation.mutate()}
            >
              {crearL10Mutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              Nueva L10
            </Button>
          )}
        </div>
      </div>

      {errores.length > 0 && (
        <Card className="border-destructive">
          <CardContent className="p-4 text-sm text-destructive">
            No se pudo cargar toda la información del dashboard: {errores[0].message}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Rocks en verde</CardTitle>
            <Target className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {cargando ? "…" : `${formatearNumero(rocksEnVerde)}%`}
            </p>
            <p className="text-xs text-muted-foreground">
              {cargando
                ? "Cargando…"
                : `${rocksCompletados} de ${rocksActivos.length} completados en ${trimestre}`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Scorecard en rojo</CardTitle>
            <BarChart3
              className={
                metricasEnRojo.length > 0 ? "h-4 w-4 text-destructive" : "h-4 w-4 text-emerald-600"
              }
            />
          </CardHeader>
          <CardContent>
            <p
              className={
                metricasEnRojo.length > 0
                  ? "text-2xl font-semibold tabular-nums text-destructive"
                  : "text-2xl font-semibold tabular-nums"
              }
            >
              {cargando ? "…" : metricasEnRojo.length}
            </p>
            <p className="text-xs text-muted-foreground">
              {cargando
                ? "Cargando…"
                : `De ${metricas.length} métricas activas · semana del ${formatearFechaCorta(semana)}`}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Issues abiertos</CardTitle>
            <AlertCircle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums">
              {cargando ? "…" : issuesAbiertos.length}
            </p>
            <p className="text-xs text-muted-foreground">
              {cargando ? "Cargando…" : "Pendientes de resolver en la lista IDS"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">To-Dos vencidos</CardTitle>
            <ListTodo
              className={
                todosVencidos.length > 0 ? "h-4 w-4 text-destructive" : "h-4 w-4 text-emerald-600"
              }
            />
          </CardHeader>
          <CardContent>
            <p
              className={
                todosVencidos.length > 0
                  ? "text-2xl font-semibold tabular-nums text-destructive"
                  : "text-2xl font-semibold tabular-nums"
              }
            >
              {cargando ? "…" : todosVencidos.length}
            </p>
            <p className="text-xs text-muted-foreground">
              {cargando ? "Cargando…" : "Acciones de minuta con fecha límite vencida"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Próxima L10</CardTitle>
            <Calendar className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-sm font-semibold">
              {cargando ? "…" : formatearFechaHora(fechaProximaL10)}
            </p>
            <p className="text-xs text-muted-foreground">
              {proximaL10 ? "Sesión programada" : "Por programar (lunes siguiente)"}
            </p>
            {proximaL10 && (
              <Button asChild size="sm" variant="link" className="h-auto p-0">
                <Link to={`/gestion/eos/l10/${proximaL10.id}`}>
                  Abrir L10 <ArrowRight className="ml-1 h-3 w-3" />
                </Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="h-4 w-4" />
              Top 5 Issues priorizados
            </CardTitle>
            <Button asChild size="sm" variant="outline">
              <Link to="/gestion/eos/issues">Ver todos</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {issuesQuery.isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando Issues…
              </div>
            ) : topIssues.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                No hay Issues abiertos.
              </div>
            ) : (
              <ol className="space-y-3">
                {topIssues.map((issue, indice) => (
                  <li key={issue.id} className="flex items-start gap-3 rounded-md border p-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {indice + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-medium break-words">{issue.titulo}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant={VARIANTE_PRIORIDAD[issue.prioridad]}>
                          {ETIQUETAS_PRIORIDAD_ISSUE[issue.prioridad]}
                        </Badge>
                        <Badge variant="outline">{ETIQUETAS_ESTADO_ISSUE[issue.estado]}</Badge>
                        <span>
                          {issue.owner_id
                            ? nombresPorId.get(issue.owner_id) || "Usuario"
                            : "Sin asignar"}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Rocks en riesgo
            </CardTitle>
            <Button asChild size="sm" variant="outline">
              <Link to="/gestion/eos/rocks">Ver Rocks</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {rocksQuery.isLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando Rocks…
              </div>
            ) : rocksEnRiesgo.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Sin Rocks en riesgo en {trimestre}.
              </div>
            ) : (
              <div className="space-y-3">
                {rocksEnRiesgo.map((rock) => (
                  <div key={rock.id} className="space-y-2 rounded-md border p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-medium break-words">{rock.titulo}</p>
                      <Badge variant="destructive">En riesgo</Badge>
                    </div>
                    <Progress value={rock.porcentaje_avance} />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>
                        {rock.owner?.full_name || rock.owner?.username || "Sin responsable"}
                      </span>
                      <span>
                        {rock.porcentaje_avance}% · Límite{" "}
                        {formatearFechaCorta(rock.fecha_limite)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList className="h-4 w-4" />
            Accesos rápidos
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/gestion/eos/vto">
              <FileText className="mr-2 h-4 w-4" />
              Editar V/TO
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/gestion/eos/scorecard">
              <BarChart3 className="mr-2 h-4 w-4" />
              Capturar Scorecard
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/gestion/eos/issues">
              <AlertCircle className="mr-2 h-4 w-4" />
              Gestionar Issues
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/gestion/eos/rocks">
              <Target className="mr-2 h-4 w-4" />
              Rocks del trimestre
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/gestion/eos/l10">
              <Calendar className="mr-2 h-4 w-4" />
              Sesiones L10
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

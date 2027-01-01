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
  ListTodo,
  Loader2,
  Plus,
  RefreshCw,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { cn } from "@/lib/utils";
import { EosTabs } from "@/components/eos/EosTabs";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_WARNING,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_PROGRESS_BAR,
  GESTION_PROGRESS_TRACK,
  GESTION_SURFACE,
  GESTION_TABS_LIST,
  GESTION_TAB_TRIGGER,
} from "@/components/gestion/gestionStyles";

const CLASE_PRIORIDAD: Record<EosIssuePrioridad, string> = {
  baja: GESTION_BADGE_NEUTRAL,
  media: GESTION_BADGE_INFO,
  alta: GESTION_BADGE_WARNING,
  critica: GESTION_BADGE_DANGER,
};

const CARD_HEADER = "flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3";
const CARD_TITLE = "text-xs font-medium text-slate-300";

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
  const actualizando =
    rocksQuery.isFetching ||
    metricasQuery.isFetching ||
    semanasQuery.isFetching ||
    issuesQuery.isFetching ||
    todosVencidosQuery.isFetching ||
    proximaL10Query.isFetching;

  const errores = [
    rocksQuery.error,
    metricasQuery.error,
    semanasQuery.error,
    issuesQuery.error,
    todosVencidosQuery.error,
    proximaL10Query.error,
  ].filter((error): error is Error => Boolean(error));

  const fechaProximaL10 = proximaL10?.fecha ?? `${proximaFecha}T16:00:00.000Z`;

  const actualizarTodo = () => {
    void queryClient.invalidateQueries({ queryKey: ["eos-dashboard-rocks"] });
    void queryClient.invalidateQueries({ queryKey: ["eos-dashboard-metricas"] });
    void queryClient.invalidateQueries({ queryKey: ["eos-dashboard-semanas"] });
    void queryClient.invalidateQueries({ queryKey: ["eos-issues"] });
    void queryClient.invalidateQueries({ queryKey: ["eos-dashboard-todos-vencidos"] });
    void queryClient.invalidateQueries({ queryKey: ["eos-dashboard-proxima-l10"] });
  };

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">EOS</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Panorama ejecutivo de Rocas, Scorecard, Issues y la próxima L10.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={actualizarTodo}
            disabled={actualizando}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", actualizando && "animate-spin")} />
            Actualizar
          </Button>
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              disabled={crearL10Mutation.isPending}
              onClick={() => crearL10Mutation.mutate()}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              {crearL10Mutation.isPending ? (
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

      {errores.length > 0 && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          No se pudo cargar toda la información del dashboard: {errores[0].message}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className={cn(GESTION_CARD, "p-4")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-slate-400">Rocas en verde</p>
            <Target className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-100 tabular-nums">
            {cargando ? "…" : `${formatearNumero(rocksEnVerde)}%`}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {cargando
              ? "Cargando…"
              : `${rocksCompletados} de ${rocksActivos.length} completados en ${trimestre}`}
          </p>
        </div>

        <div className={cn(GESTION_CARD, "p-4")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-slate-400">Scorecard en rojo</p>
            <BarChart3
              className={cn(
                "h-3.5 w-3.5",
                metricasEnRojo.length > 0 ? "text-rose-400" : "text-emerald-400",
              )}
            />
          </div>
          <p
            className={cn(
              "mt-2 text-2xl font-semibold tracking-tight tabular-nums",
              metricasEnRojo.length > 0 ? "text-rose-300" : "text-slate-100",
            )}
          >
            {cargando ? "…" : metricasEnRojo.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {cargando
              ? "Cargando…"
              : `De ${metricas.length} métricas activas · semana del ${formatearFechaCorta(semana)}`}
          </p>
        </div>

        <div className={cn(GESTION_CARD, "p-4")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-slate-400">Issues abiertos</p>
            <AlertCircle className="h-3.5 w-3.5 text-amber-300" />
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-100 tabular-nums">
            {cargando ? "…" : issuesAbiertos.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {cargando ? "Cargando…" : "Pendientes de resolver en la lista IDS"}
          </p>
        </div>

        <div className={cn(GESTION_CARD, "p-4")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-slate-400">To-Dos vencidos</p>
            <ListTodo
              className={cn(
                "h-3.5 w-3.5",
                todosVencidos.length > 0 ? "text-rose-400" : "text-emerald-400",
              )}
            />
          </div>
          <p
            className={cn(
              "mt-2 text-2xl font-semibold tracking-tight tabular-nums",
              todosVencidos.length > 0 ? "text-rose-300" : "text-slate-100",
            )}
          >
            {cargando ? "…" : todosVencidos.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {cargando ? "Cargando…" : "Acciones de minuta con fecha límite vencida"}
          </p>
        </div>

        <div className={cn(GESTION_CARD, "p-4")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-slate-400">Próxima L10</p>
            <Calendar className="h-3.5 w-3.5 text-indigo-300" />
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-100 tabular-nums">
            {cargando ? "…" : formatearFechaHora(fechaProximaL10)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {proximaL10 ? "Sesión programada" : "Por programar (lunes siguiente)"}
          </p>
          {proximaL10 && (
            <Link
              to={`/gestion/eos/l10/${proximaL10.id}`}
              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
            >
              Abrir L10 <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>

      <div className={GESTION_CARD}>
        <div className={CARD_HEADER}>
          <h2 className={CARD_TITLE}>Foco de la semana</h2>
          <span className="text-[11px] text-slate-500 tabular-nums">
            {trimestre} · semana del {formatearFechaCorta(semana)}
          </span>
        </div>
        <div className="p-3">
          <Tabs defaultValue="issues">
            <TabsList className={GESTION_TABS_LIST}>
              <TabsTrigger value="issues" className={GESTION_TAB_TRIGGER}>
                Issues priorizados <span className="tabular-nums">({topIssues.length})</span>
              </TabsTrigger>
              <TabsTrigger value="rocks" className={GESTION_TAB_TRIGGER}>
                Rocas en riesgo <span className="tabular-nums">({rocksEnRiesgo.length})</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="issues" className="mt-3">
              {issuesQuery.isLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Cargando Issues…
                </div>
              ) : topIssues.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-xs text-slate-400">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  No hay Issues abiertos.
                </div>
              ) : (
                <ol className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.06]">
                  {topIssues.map((issue, indice) => (
                    <li key={issue.id} className="flex items-start gap-3 px-3 py-2.5">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-[10px] font-medium text-slate-300 tabular-nums">
                        {indice + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="break-words text-xs font-medium text-slate-200">
                          {issue.titulo}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-5 px-2 text-[10px] font-medium",
                              CLASE_PRIORIDAD[issue.prioridad],
                            )}
                          >
                            {ETIQUETAS_PRIORIDAD_ISSUE[issue.prioridad]}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={cn(
                              "h-5 px-2 text-[10px] font-medium",
                              GESTION_BADGE_NEUTRAL,
                            )}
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
                    </li>
                  ))}
                </ol>
              )}
              <div className="mt-3 flex justify-end">
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className={cn(GESTION_BUTTON_OUTLINE, "h-7 px-2.5 text-[11px]")}
                >
                  <Link to="/gestion/eos/issues">Ver todos los Issues</Link>
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="rocks" className="mt-3">
              {rocksQuery.isLoading ? (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Cargando Rocas…
                </div>
              ) : rocksEnRiesgo.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-dashed border-white/[0.08] px-4 py-6 text-xs text-slate-400">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  Sin Rocas en riesgo en {trimestre}.
                </div>
              ) : (
                <div className="space-y-2">
                  {rocksEnRiesgo.map((rock) => (
                    <div
                      key={rock.id}
                      className="space-y-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="break-words text-xs font-medium text-slate-200">
                          {rock.titulo}
                        </p>
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-2 text-[10px] font-medium",
                            GESTION_BADGE_DANGER,
                          )}
                        >
                          <AlertTriangle className="mr-1 h-3 w-3" /> En riesgo
                        </Badge>
                      </div>
                      <div className={GESTION_PROGRESS_TRACK}>
                        <div
                          className={GESTION_PROGRESS_BAR}
                          style={{ width: `${Math.min(rock.porcentaje_avance ?? 0, 100)}%` }}
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>
                          {rock.owner?.full_name || rock.owner?.username || "Sin responsable"}
                        </span>
                        <span className="tabular-nums">
                          {rock.porcentaje_avance}% · Límite{" "}
                          {formatearFechaCorta(rock.fecha_limite)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-3 flex justify-end">
                <Button
                  asChild
                  size="sm"
                  variant="outline"
                  className={cn(GESTION_BUTTON_OUTLINE, "h-7 px-2.5 text-[11px]")}
                >
                  <Link to="/gestion/eos/rocks">Ver Rocas</Link>
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

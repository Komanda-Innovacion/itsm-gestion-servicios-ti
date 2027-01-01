import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Download, Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScorecardTable, type ValoresMetricaSemana } from "@/components/eos/ScorecardTable";
import {
  ScorecardCaptureDialog,
  type FilaCapturaSemana,
} from "@/components/eos/ScorecardCaptureDialog";
import { MetricaDialog } from "@/components/eos/MetricaDialog";
import { IssueDialog } from "@/components/eos/IssueDialog";
import { EosTabs } from "@/components/eos/EosTabs";
import { eosScorecardService, upsertValoresSemana } from "@/services/eosScorecardService";
import { eosAlertsService } from "@/services/eosAlertsService";
import { listarPerfilesEos } from "@/services/eosCommon";
import type { MetricaFormValues, IssueFormValues } from "@/schemas/eosSchema";
import type { EosMetrica, EosValorSemana } from "@/types/eos";
import {
  calcularTendencia,
  domingoDeSemana,
  escaparCsv,
  evaluarEstado,
  formatearFechaCorta,
  formatearFechaISO,
  formatearNumero,
  lunesDeSemana,
  sumarDias,
} from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_INPUT,
  GESTION_LABEL,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

function etiquetaEstadoCsv(estado: "verde" | "rojo" | "sin_datos"): string {
  if (estado === "verde") return "En meta";
  if (estado === "rojo") return "Fuera de meta";
  return "Sin captura";
}

function textoConUnidad(valor: number | null | undefined, unidad?: string | null): string {
  if (valor === null || valor === undefined) return "—";
  return `${formatearNumero(valor)}${unidad ? ` ${unidad}` : ""}`;
}

export default function EosScorecardPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();

  const [semana, setSemana] = useState(() => lunesDeSemana(new Date()));
  const [ownerFiltro, setOwnerFiltro] = useState("todos");
  const [capturaAbierta, setCapturaAbierta] = useState(false);
  const [metricaDialogAbierto, setMetricaDialogAbierto] = useState(false);
  const [metricaEditando, setMetricaEditando] = useState<EosMetrica | null>(null);
  const [issueDialog, setIssueDialog] = useState<{
    abierto: boolean;
    inicial?: Partial<IssueFormValues>;
  }>({ abierto: false });

  const semanaAnterior = sumarDias(semana, -7);

  const { data: perfiles = [] } = useQuery({
    queryKey: ["eos-perfiles"],
    queryFn: listarPerfilesEos,
  });

  const {
    data: metricas = [],
    isLoading: cargandoMetricas,
    error: errorMetricas,
    refetch: refetchMetricas,
    isFetching: fetchingMetricas,
  } = useQuery({
    queryKey: ["eos-scorecard-metricas", "activas"],
    queryFn: () => eosScorecardService.fetchMetricas(true),
  });

  const {
    data: valoresSemanas = [],
    isLoading: cargandoValores,
    error: errorValores,
    refetch: refetchValores,
    isFetching: fetchingValores,
  } = useQuery({
    queryKey: ["eos-scorecard-semanas", semana],
    queryFn: () => eosScorecardService.fetchSemanas([semana, semanaAnterior]),
  });

  const valoresPorMetrica = useMemo(() => {
    const mapa: Record<string, ValoresMetricaSemana> = {};
    for (const metrica of metricas) {
      mapa[metrica.id] = {};
    }
    for (const fila of valoresSemanas) {
      const entrada = mapa[fila.metrica_id] ?? {};
      if (fila.semana_inicio === semana) entrada.actual = fila;
      if (fila.semana_inicio === semanaAnterior) entrada.anterior = fila;
      mapa[fila.metrica_id] = entrada;
    }
    return mapa;
  }, [metricas, valoresSemanas, semana, semanaAnterior]);

  const valoresSemanaActual = useMemo<Record<string, EosValorSemana | undefined>>(() => {
    const mapa: Record<string, EosValorSemana | undefined> = {};
    for (const metrica of metricas) {
      mapa[metrica.id] = valoresPorMetrica[metrica.id]?.actual;
    }
    return mapa;
  }, [metricas, valoresPorMetrica]);

  const metricasFiltradas = useMemo(
    () =>
      metricas.filter(
        (metrica) => ownerFiltro === "todos" || metrica.owner_id === ownerFiltro,
      ),
    [metricas, ownerFiltro],
  );

  const guardarMetricaMutation = useMutation({
    mutationFn: async (variables: { id?: string; valores: MetricaFormValues }) => {
      if (variables.id) {
        await eosScorecardService.actualizarMetrica(variables.id, variables.valores);
        return;
      }
      await eosScorecardService.crearMetrica(variables.valores);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["eos-scorecard-metricas"] });
      toast.success(variables.id ? "Métrica actualizada" : "Métrica creada");
      setMetricaDialogAbierto(false);
      setMetricaEditando(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo guardar la métrica: ${err.message}`);
    },
  });

  const capturaMutation = useMutation({
    mutationFn: (filas: FilaCapturaSemana[]) => upsertValoresSemana(semana, filas),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-scorecard-semanas"] });
      toast.success("Captura semanal guardada");
      setCapturaAbierta(false);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo guardar la captura: ${err.message}`);
    },
  });

  const recalcularMutation = useMutation({
    mutationFn: async () => {
      const actualizadas = await eosScorecardService.recalcularMetricas(semana);
      await eosAlertsService.enviarPendientes().catch(() => undefined);
      return actualizadas;
    },
    onSuccess: (actualizadas) => {
      queryClient.invalidateQueries({ queryKey: ["eos-scorecard-semanas"] });
      queryClient.invalidateQueries({ queryKey: ["eos-alertas"] });
      toast.success(`Métricas recalculadas (${actualizadas})`);
    },
    onError: (err: Error) => {
      toast.error(`No se pudieron recalcular las métricas: ${err.message}`);
    },
  });

  const manejarCambioSemana = (valor: string) => {
    if (!valor) return;
    try {
      setSemana(lunesDeSemana(valor));
    } catch {
      toast.error("La fecha seleccionada no es válida");
    }
  };

  const exportarCsv = () => {
    const encabezados = [
      "Métrica",
      "Dueño",
      "Meta",
      "Real",
      "Estado",
      "Tendencia vs. semana anterior",
    ];
    const filas = metricasFiltradas.map((metrica) => {
      const valorSemana = valoresPorMetrica[metrica.id];
      const actual = valorSemana?.actual;
      const anterior = valorSemana?.anterior;
      const meta = actual?.meta ?? metrica.meta ?? null;
      const real = actual?.valor ?? null;
      const estado = evaluarEstado(metrica.direccion, meta, real);
      const tendencia = calcularTendencia(metrica.direccion, real, anterior?.valor ?? null);
      const dueno = metrica.owner?.full_name || metrica.owner?.username || "Sin asignar";
      let textoObjetivo = "Sin dato";
      if (tendencia.sentido === "igual") {
        textoObjetivo = "Sin cambio";
      } else if (tendencia.sentido !== "sin_datos") {
        const prefijo =
          tendencia.diferencia !== null && tendencia.diferencia > 0 ? "+" : "";
        textoObjetivo = `${tendencia.favorable ? "Mejor" : "Peor"} (${prefijo}${formatearNumero(
          tendencia.diferencia,
        )})`;
      }
      return [
        metrica.nombre,
        dueno,
        meta === null ? "" : meta,
        real === null ? "" : real,
        etiquetaEstadoCsv(estado),
        textoObjetivo,
      ]
        .map((valor) => escaparCsv(valor))
        .join(",");
    });

    const contenido = `\uFEFF${[encabezados.map((valor) => escaparCsv(valor)).join(","), ...filas].join(
      "\r\n",
    )}`;
    const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `scorecard-${semana}.csv`;
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  };

  const abrirIssueDesdeMetrica = (metrica: EosMetrica) => {
    const valorSemana = valoresPorMetrica[metrica.id];
    const meta = valorSemana?.actual?.meta ?? metrica.meta ?? null;
    const real = valorSemana?.actual?.valor ?? null;
    const dueno = metrica.owner?.full_name || metrica.owner?.username || "Sin asignar";
    setIssueDialog({
      abierto: true,
      inicial: {
        titulo: `Métrica fuera de meta: ${metrica.nombre}`.slice(0, 300),
        descripcion: [
          `La métrica "${metrica.nombre}" quedó fuera de meta en la semana del ${formatearFechaCorta(
            semana,
          )}.`,
          `Meta: ${textoConUnidad(meta, metrica.unidad)}`,
          `Real: ${textoConUnidad(real, metrica.unidad)}`,
          `Responsable: ${dueno}`,
        ].join("\n"),
        prioridad: "alta",
        estado: "abierto",
        owner_id: metrica.owner_id ?? null,
        fecha_identificacion: formatearFechaISO(new Date()),
        metrica_id: metrica.id,
      },
    });
  };

  const cargando = cargandoMetricas || cargandoValores;
  const actualizando = fetchingMetricas || fetchingValores;
  const error = errorMetricas || errorValores;

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Scorecard</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Métricas semanales con meta, valor real, semáforo y tendencia.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void refetchMetricas();
              void refetchValores();
            }}
            disabled={actualizando}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", actualizando && "animate-spin")} />
            Actualizar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportarCsv}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <Download className="h-3.5 w-3.5" />
            Exportar CSV
          </Button>
          {isAdmin && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={recalcularMutation.isPending}
                onClick={() => recalcularMutation.mutate()}
                className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
              >
                {recalcularMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                Recalcular
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setMetricaEditando(null);
                  setMetricaDialogAbierto(true);
                }}
                className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
              >
                <Plus className="h-3.5 w-3.5" />
                Nueva métrica
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setCapturaAbierta(true)}
                className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Capturar semana
              </Button>
            </>
          )}
        </div>
      </div>

      <EosTabs />

      <div className={cn(GESTION_CARD, "flex flex-col gap-3 p-3.5 md:flex-row md:items-end md:justify-between")}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <label htmlFor="scorecard-semana" className={GESTION_LABEL}>
              Semana
            </label>
            <Input
              id="scorecard-semana"
              type="date"
              className={cn(GESTION_INPUT, "w-[180px] tabular-nums")}
              value={semana}
              onChange={(e) => manejarCambioSemana(e.target.value)}
            />
          </div>
          <p className="text-[11px] text-slate-400 sm:pb-2 tabular-nums">
            Lunes {formatearFechaCorta(semana)} al domingo {formatearFechaCorta(domingoDeSemana(semana))}
          </p>
        </div>

        <div className="space-y-1">
          <label htmlFor="scorecard-owner" className={GESTION_LABEL}>
            Filtrar por dueño
          </label>
          <Select value={ownerFiltro} onValueChange={setOwnerFiltro}>
            <SelectTrigger id="scorecard-owner" className={cn(GESTION_SELECT_TRIGGER, "w-[220px]")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent className={GESTION_SELECT_CONTENT}>
              <SelectItem value="todos" className={GESTION_SELECT_ITEM}>
                Todos los dueños
              </SelectItem>
              {perfiles.map((perfil) => (
                <SelectItem key={perfil.id} value={perfil.id} className={GESTION_SELECT_ITEM}>
                  {perfil.full_name || perfil.username}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          No se pudo cargar el Scorecard: {(error as Error).message}
        </div>
      )}

      {cargando ? (
        <div className={cn(GESTION_CARD, "flex items-center gap-2 p-6 text-xs text-slate-400")}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Cargando Scorecard...
        </div>
      ) : (
        <ScorecardTable
          metricas={metricasFiltradas}
          valores={valoresPorMetrica}
          puedeEditar={isAdmin}
          onCrearIssue={abrirIssueDesdeMetrica}
          onEditarMetrica={(metrica) => {
            setMetricaEditando(metrica);
            setMetricaDialogAbierto(true);
          }}
        />
      )}

      {capturaAbierta && (
        <ScorecardCaptureDialog
          open={capturaAbierta}
          onOpenChange={setCapturaAbierta}
          semana={semana}
          metricas={metricas}
          valoresSemana={valoresSemanaActual}
          guardando={capturaMutation.isPending}
          onGuardar={async (filas) => {
            await capturaMutation.mutateAsync(filas);
          }}
        />
      )}

      <MetricaDialog
        open={metricaDialogAbierto}
        onOpenChange={(abierto) => {
          setMetricaDialogAbierto(abierto);
          if (!abierto) setMetricaEditando(null);
        }}
        metrica={metricaEditando}
        perfiles={perfiles}
        guardando={guardarMetricaMutation.isPending}
        onSubmit={async (valores) => {
          await guardarMetricaMutation.mutateAsync({
            id: metricaEditando?.id,
            valores,
          });
        }}
      />

      <IssueDialog
        open={issueDialog.abierto}
        onOpenChange={(abierto) =>
          setIssueDialog((previo) => ({
            abierto,
            inicial: abierto ? previo.inicial : undefined,
          }))
        }
        valoresIniciales={issueDialog.inicial}
      />
    </div>
  );
}

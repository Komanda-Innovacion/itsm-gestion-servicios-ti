import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Download, Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  } = useQuery({
    queryKey: ["eos-scorecard-metricas", "activas"],
    queryFn: () => eosScorecardService.fetchMetricas(true),
  });

  const {
    data: valoresSemanas = [],
    isLoading: cargandoValores,
    error: errorValores,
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
  const error = errorMetricas || errorValores;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="type-page-title">Scorecard</h1>
          <p className="text-muted-foreground">
            Métricas semanales con meta, valor real, semáforo y tendencia.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={exportarCsv}>
            <Download className="mr-2 h-4 w-4" />
            Exportar CSV
          </Button>
          {isAdmin && (
            <>
              <Button
                type="button"
                variant="outline"
                disabled={recalcularMutation.isPending}
                onClick={() => recalcularMutation.mutate()}
              >
                {recalcularMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="mr-2 h-4 w-4" />
                )}
                Recalcular ahora
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMetricaEditando(null);
                  setMetricaDialogAbierto(true);
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Nueva métrica
              </Button>
              <Button type="button" onClick={() => setCapturaAbierta(true)}>
                <ClipboardList className="mr-2 h-4 w-4" />
                Capturar semana
              </Button>
            </>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 p-4 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <label htmlFor="scorecard-semana" className="text-sm font-medium">
                Semana
              </label>
              <Input
                id="scorecard-semana"
                type="date"
                className="w-[190px]"
                value={semana}
                onChange={(e) => manejarCambioSemana(e.target.value)}
              />
            </div>
            <p className="text-sm text-muted-foreground sm:pb-2">
              Semana del lunes {formatearFechaCorta(semana)} al domingo{" "}
              {formatearFechaCorta(domingoDeSemana(semana))}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="scorecard-owner" className="text-sm font-medium">
              Filtrar por dueño
            </label>
            <Select value={ownerFiltro} onValueChange={setOwnerFiltro}>
              <SelectTrigger id="scorecard-owner" className="w-[240px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos los dueños</SelectItem>
                {perfiles.map((perfil) => (
                  <SelectItem key={perfil.id} value={perfil.id}>
                    {perfil.full_name || perfil.username}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {error && (
        <Card className="border-destructive">
          <CardContent className="p-4 text-sm text-destructive">
            No se pudo cargar el Scorecard: {(error as Error).message}
          </CardContent>
        </Card>
      )}

      {cargando ? (
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando Scorecard...
          </CardContent>
        </Card>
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

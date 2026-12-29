import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { eosVtoService } from "@/services/eosVtoService";
import { eosAsientoService } from "@/services/eosAsientoService";
import { CALIFICACIONES_PEOPLE_ANALYZER } from "@/schemas/eosSchema";
import { calcularResumenPeopleAnalyzer, extraerValoresCentrales } from "@/lib/eos";
import { cn } from "@/lib/utils";
import type {
  EosAsiento,
  EosCalificacionValor,
  EosPeopleAnalyzerCalificacion,
  EosPerfil,
} from "@/types/eos";

const PEOPLE_ANALYZER_QUERY_KEY = ["eos-people-analyzer"] as const;

interface PeopleAnalyzerSectionProps {
  perfiles: EosPerfil[];
  asientos: EosAsiento[];
  puedeEditar: boolean;
}

function claseCalificacion(valor?: EosCalificacionValor | null): string {
  if (valor === "+") {
    return "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
  }
  if (valor === "+/-") {
    return "border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  }
  if (valor === "-") {
    return "border-destructive/60 bg-destructive/10 text-destructive";
  }
  return "";
}

export function PeopleAnalyzerSection({
  perfiles,
  asientos,
  puedeEditar,
}: PeopleAnalyzerSectionProps) {
  const queryClient = useQueryClient();

  const {
    data: vto,
    isLoading: cargandoVto,
    error: errorVto,
  } = useQuery({
    queryKey: ["eos-vto-vigente"],
    queryFn: () => eosVtoService.fetchVigente(),
  });

  const {
    data: calificaciones = [],
    isLoading: cargandoCalificaciones,
    error: errorCalificaciones,
  } = useQuery({
    queryKey: PEOPLE_ANALYZER_QUERY_KEY,
    queryFn: () => eosAsientoService.fetchCalificaciones(),
  });

  const valores = useMemo(
    () => extraerValoresCentrales(vto?.valores_centrales),
    [vto?.valores_centrales],
  );

  const calificacionesPorPersona = useMemo(() => {
    const mapa = new Map<string, Map<number, EosCalificacionValor>>();
    for (const item of calificaciones) {
      const porValor = mapa.get(item.persona_id) ?? new Map<number, EosCalificacionValor>();
      porValor.set(item.valor_index, item.calificacion);
      mapa.set(item.persona_id, porValor);
    }
    return mapa;
  }, [calificaciones]);

  const personasOrdenadas = useMemo(() => {
    const conAsientoActivo = new Set(
      asientos.filter((asiento) => asiento.activo && asiento.persona_id).map((a) => a.persona_id),
    );
    return [...perfiles].sort((a, b) => {
      const aConAsiento = a.id && conAsientoActivo.has(a.id) ? 1 : 0;
      const bConAsiento = b.id && conAsientoActivo.has(b.id) ? 1 : 0;
      if (aConAsiento !== bConAsiento) return bConAsiento - aConAsiento;
      const nombreA = a.full_name || a.username || "";
      const nombreB = b.full_name || b.username || "";
      return nombreA.localeCompare(nombreB, "es", { sensitivity: "base" });
    });
  }, [perfiles, asientos]);

  const asientosPorPersona = useMemo(() => {
    const mapa = new Map<string, string[]>();
    for (const asiento of asientos) {
      if (!asiento.activo || !asiento.persona_id) continue;
      const lista = mapa.get(asiento.persona_id) ?? [];
      lista.push(asiento.nombre_asiento);
      mapa.set(asiento.persona_id, lista);
    }
    return mapa;
  }, [asientos]);

  const calificacionMutation = useMutation({
    mutationFn: (variables: {
      persona_id: string;
      valor_index: number;
      calificacion: EosCalificacionValor;
    }) => eosAsientoService.guardarCalificacion(variables),
    onSuccess: (guardada) => {
      queryClient.setQueryData<EosPeopleAnalyzerCalificacion[]>(
        PEOPLE_ANALYZER_QUERY_KEY,
        (actuales = []) => {
          const indice = actuales.findIndex(
            (item) =>
              item.persona_id === guardada.persona_id &&
              item.valor_index === guardada.valor_index,
          );
          if (indice === -1) return [...actuales, guardada];
          const copia = [...actuales];
          copia[indice] = guardada;
          return copia;
        },
      );
    },
    onError: (err: Error) => {
      toast.error(`No se pudo guardar la calificación: ${err.message}`);
    },
  });

  const manejarCalificacion = (
    personaId: string,
    valorIndex: number,
    calificacion: EosCalificacionValor,
  ) => {
    calificacionMutation.mutate({
      persona_id: personaId,
      valor_index: valorIndex,
      calificacion,
    });
  };

  const cargando = cargandoVto || cargandoCalificaciones;
  const error = errorVto ?? errorCalificaciones;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <CardTitle className="text-base">People Analyzer</CardTitle>
            <CardDescription>
              Evalúa a cada persona contra los valores del V/TO vigente: '+' cumple, '+/-' cumple
              con reservas y '-' no cumple.
            </CardDescription>
          </div>
          {calificacionMutation.isPending && (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Guardando...
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p className="text-sm text-destructive">
            No se pudo cargar el People Analyzer: {(error as Error).message}
          </p>
        )}

        {cargando ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando People Analyzer...
          </div>
        ) : !vto ? (
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>No hay un V/TO vigente. Captura y aprueba el V/TO para evaluar sus valores.</p>
            <Link
              to="/gestion/eos/vto"
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              Ir al V/TO
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        ) : valores.length === 0 ? (
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              El V/TO vigente no tiene valores centrales capturados. Agrega un valor por línea en el
              V/TO para generar la matriz.
            </p>
            <Link
              to="/gestion/eos/vto"
              className="inline-flex items-center gap-1 text-primary underline underline-offset-4"
            >
              Definir valores en el V/TO
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        ) : (
          <>
            {(valores.length < 3 || valores.length > 5) && (
              <Alert className="border-amber-500/60">
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <AlertTitle>Valores fuera del rango recomendado</AlertTitle>
                <AlertDescription>
                  El V/TO vigente tiene {valores.length}{" "}
                  {valores.length === 1 ? "valor" : "valores"}; EOS recomienda entre 3 y 5 valores
                  centrales.
                </AlertDescription>
              </Alert>
            )}

            {personasOrdenadas.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No hay perfiles disponibles para evaluar.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted/40">
                    <tr>
                      <th className="min-w-[200px] px-3 py-2 text-left font-medium">Persona</th>
                      {valores.map((valor) => (
                        <th
                          key={valor}
                          className="min-w-[120px] px-3 py-2 text-center font-medium"
                        >
                          {valor}
                        </th>
                      ))}
                      <th className="min-w-[90px] px-3 py-2 text-center font-medium">'+'</th>
                      <th className="min-w-[150px] px-3 py-2 text-left font-medium">Resumen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {personasOrdenadas.map((perfil) => {
                      const nombre = perfil.full_name || perfil.username;
                      const porValor = calificacionesPorPersona.get(perfil.id);
                      const calificacionesFila = valores.map((_, indice) =>
                        porValor?.get(indice),
                      );
                      const resumen = calcularResumenPeopleAnalyzer(
                        valores.length,
                        calificacionesFila,
                      );
                      const nombresAsientos = asientosPorPersona.get(perfil.id) ?? [];

                      return (
                        <tr key={perfil.id} className="border-b last:border-b-0">
                          <td className="px-3 py-2 align-top">
                            <div className="font-medium">{nombre}</div>
                            {nombresAsientos.length > 0 && (
                              <div className="text-xs text-muted-foreground">
                                {nombresAsientos.join(", ")}
                              </div>
                            )}
                          </td>
                          {valores.map((valor, indice) => {
                            const actual = calificacionesFila[indice];
                            return (
                              <td key={`${perfil.id}-${indice}`} className="px-3 py-2 text-center">
                                <Select
                                  value={actual ?? undefined}
                                  onValueChange={(seleccion) =>
                                    manejarCalificacion(
                                      perfil.id,
                                      indice,
                                      seleccion as EosCalificacionValor,
                                    )
                                  }
                                  disabled={!puedeEditar}
                                >
                                  <SelectTrigger
                                    className={cn(
                                      "mx-auto h-8 w-[84px] justify-center text-center",
                                      claseCalificacion(actual),
                                    )}
                                    aria-label={`Calificación de ${nombre} en el valor ${valor}`}
                                  >
                                    <SelectValue placeholder="—" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {CALIFICACIONES_PEOPLE_ANALYZER.map((opcion) => (
                                      <SelectItem key={opcion} value={opcion}>
                                        {opcion}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </td>
                            );
                          })}
                          <td className="px-3 py-2 text-center align-middle">
                            <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                              {resumen.positivos}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {resumen.evaluados}/{resumen.totalValores} evaluados
                            </div>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            {resumen.cumpleGenteCorrecta ? (
                              <Badge className="border-emerald-500/60 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15 dark:text-emerald-400">
                                Gente correcta
                              </Badge>
                            ) : resumen.negativos > 0 ? (
                              <Badge variant="destructive">No cumple</Badge>
                            ) : (
                              <Badge variant="outline">Pendiente</Badge>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

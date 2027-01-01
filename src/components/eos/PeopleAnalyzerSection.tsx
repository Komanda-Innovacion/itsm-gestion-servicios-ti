import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InfoTooltip } from "@/components/intelligence-dashboard/InfoTooltip";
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
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
} from "@/components/gestion/gestionStyles";

const PEOPLE_ANALYZER_QUERY_KEY = ["eos-people-analyzer"] as const;

interface PeopleAnalyzerSectionProps {
  perfiles: EosPerfil[];
  asientos: EosAsiento[];
  puedeEditar: boolean;
}

function claseCalificacion(valor?: EosCalificacionValor | null): string {
  if (valor === "+") return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  if (valor === "+/-") return "border-amber-500/30 bg-amber-500/10 text-amber-300";
  if (valor === "-") return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  return "border-white/[0.08] bg-transparent text-slate-300";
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
    <div className={GESTION_CARD}>
      <div className="flex flex-col gap-2 border-b border-white/[0.06] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5">
          <h2 className="text-xs font-medium text-slate-300">People Analyzer</h2>
          <InfoTooltip label="Cómo leer el People Analyzer">
            Evalúa a cada persona contra los valores del V/TO vigente: &apos;+&apos; cumple,
            &apos;+/-&apos; cumple con reservas y &apos;-&apos; no cumple.
          </InfoTooltip>
        </div>
        {calificacionMutation.isPending && (
          <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Loader2 className="h-3 w-3 animate-spin" />
            Guardando...
          </span>
        )}
      </div>

      <div className="space-y-3 p-4">
        {error && (
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            No se pudo cargar el People Analyzer: {(error as Error).message}
          </div>
        )}

        {cargando ? (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Cargando People Analyzer...
          </div>
        ) : !vto ? (
          <div className={cn(GESTION_EMPTY, "py-8")}>
            <p className="text-xs text-slate-400">
              No hay un V/TO vigente. Captura y aprueba el V/TO para evaluar sus valores.
            </p>
            <Link
              to="/gestion/eos/vto"
              className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 hover:underline"
            >
              Ir al V/TO
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        ) : valores.length === 0 ? (
          <div className={cn(GESTION_EMPTY, "py-8")}>
            <p className="text-xs text-slate-400">
              El V/TO vigente no tiene valores centrales capturados. Agrega un valor por línea en
              el V/TO para generar la matriz.
            </p>
            <Link
              to="/gestion/eos/vto"
              className="inline-flex items-center gap-1 text-[11px] text-indigo-400 hover:text-indigo-300 hover:underline"
            >
              Definir valores en el V/TO
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        ) : (
          <>
            {(valores.length < 3 || valores.length > 5) && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                <div className="space-y-0.5 text-[11px]">
                  <p className="font-medium text-amber-200">Valores fuera del rango recomendado</p>
                  <p className="text-amber-200/70">
                    El V/TO vigente tiene <span className="tabular-nums">{valores.length}</span>{" "}
                    {valores.length === 1 ? "valor" : "valores"}; EOS recomienda entre 3 y 5 valores
                    centrales.
                  </p>
                </div>
              </div>
            )}

            {personasOrdenadas.length === 0 ? (
              <p className="text-xs text-slate-400">
                No hay perfiles disponibles para evaluar.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
                <table className="w-full text-sm">
                  <thead className="border-b border-white/[0.06] bg-white/[0.02]">
                    <tr>
                      <th className="min-w-[200px] px-3 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-slate-500">
                        Persona
                      </th>
                      {valores.map((valor) => (
                        <th
                          key={valor}
                          className="min-w-[120px] px-3 py-2 text-center text-[10px] font-medium uppercase tracking-wider text-slate-500"
                        >
                          {valor}
                        </th>
                      ))}
                      <th className="min-w-[90px] px-3 py-2 text-center text-[10px] font-medium uppercase tracking-wider text-slate-500">
                        &apos;+&apos;
                      </th>
                      <th className="min-w-[150px] px-3 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-slate-500">
                        Resumen
                      </th>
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
                        <tr
                          key={perfil.id}
                          className="border-b border-white/[0.06] last:border-b-0 hover:bg-white/[0.02]"
                        >
                          <td className="px-3 py-2 align-top">
                            <div className="text-xs font-medium text-slate-200">{nombre}</div>
                            {nombresAsientos.length > 0 && (
                              <div className="text-[10px] text-slate-500">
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
                                      "mx-auto h-7 w-[80px] justify-center border text-center text-[11px]",
                                      claseCalificacion(actual),
                                    )}
                                    aria-label={`Calificación de ${nombre} en el valor ${valor}`}
                                  >
                                    <SelectValue placeholder="—" />
                                  </SelectTrigger>
                                  <SelectContent className={GESTION_SELECT_CONTENT}>
                                    {CALIFICACIONES_PEOPLE_ANALYZER.map((opcion) => (
                                      <SelectItem
                                        key={opcion}
                                        value={opcion}
                                        className={GESTION_SELECT_ITEM}
                                      >
                                        {opcion}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </td>
                            );
                          })}
                          <td className="px-3 py-2 text-center align-middle">
                            <div className="text-xs font-semibold text-emerald-300 tabular-nums">
                              {resumen.positivos}
                            </div>
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {resumen.evaluados}/{resumen.totalValores} evaluados
                            </div>
                          </td>
                          <td className="px-3 py-2 align-middle">
                            {resumen.cumpleGenteCorrecta ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "h-5 px-2 text-[10px] font-medium",
                                  GESTION_BADGE_SUCCESS,
                                )}
                              >
                                Gente correcta
                              </Badge>
                            ) : resumen.negativos > 0 ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "h-5 px-2 text-[10px] font-medium",
                                  GESTION_BADGE_DANGER,
                                )}
                              >
                                No cumple
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className={cn(
                                  "h-5 px-2 text-[10px] font-medium",
                                  GESTION_BADGE_NEUTRAL,
                                )}
                              >
                                Pendiente
                              </Badge>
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
      </div>
    </div>
  );
}

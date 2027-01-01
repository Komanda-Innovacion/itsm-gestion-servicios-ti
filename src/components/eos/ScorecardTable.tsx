import { ArrowDownRight, ArrowUpRight, Minus, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EosMetrica, EosValorSemana } from "@/types/eos";
import {
  calcularTendencia,
  evaluarEstado,
  formatearFechaHora,
  formatearNumero,
  type EstadoSemaforo,
} from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_CARD,
  GESTION_EMPTY,
} from "@/components/gestion/gestionStyles";

export interface ValoresMetricaSemana {
  actual?: EosValorSemana;
  anterior?: EosValorSemana;
}

interface ScorecardTableProps {
  metricas: EosMetrica[];
  valores: Record<string, ValoresMetricaSemana>;
  puedeEditar: boolean;
  onCrearIssue: (metrica: EosMetrica) => void;
  onEditarMetrica: (metrica: EosMetrica) => void;
}

function conUnidad(valor: number | null | undefined, unidad?: string | null): string {
  if (valor === null || valor === undefined) return "—";
  return `${formatearNumero(valor)}${unidad ? ` ${unidad}` : ""}`;
}

function etiquetaEstado(estado: EstadoSemaforo): string {
  if (estado === "verde") return "En meta";
  if (estado === "rojo") return "Fuera de meta";
  return "Sin captura";
}

export function ScorecardTable({
  metricas,
  valores,
  puedeEditar,
  onCrearIssue,
  onEditarMetrica,
}: ScorecardTableProps) {
  if (metricas.length === 0) {
    return (
      <div className={GESTION_EMPTY}>
        <p className="text-xs text-slate-400">
          No hay métricas activas para el filtro seleccionado.
        </p>
      </div>
    );
  }

  return (
    <div className={cn(GESTION_CARD, "overflow-hidden")}>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-white/[0.06] hover:bg-transparent">
              {[
                "Métrica",
                "Dueño",
                "Meta",
                "Real",
                "Estado",
                "Tendencia vs. semana anterior",
                ...(puedeEditar ? ["Acciones"] : []),
              ].map((label, i) => (
                <TableHead
                  key={label}
                  className={cn(
                    "h-9 text-[10px] font-medium uppercase tracking-wider text-slate-500",
                    i === 6 && "text-right",
                  )}
                >
                  {label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {metricas.map((metrica) => {
              const valorSemana = valores[metrica.id];
              const actual = valorSemana?.actual;
              const anterior = valorSemana?.anterior;
              const meta = actual?.meta ?? metrica.meta ?? null;
              const real = actual?.valor ?? null;
              const estado = evaluarEstado(metrica.direccion, meta, real);
              const tendencia = calcularTendencia(metrica.direccion, real, anterior?.valor ?? null);
              const dueno = metrica.owner?.full_name || metrica.owner?.username || "Sin asignar";

              return (
                <TableRow
                  key={metrica.id}
                  className="border-white/[0.06] transition-colors hover:bg-white/[0.03]"
                >
                  <TableCell className="py-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-slate-200">{metrica.nombre}</span>
                      {metrica.fuente === "auto" && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "h-5 px-1.5 text-[10px] font-medium",
                            GESTION_BADGE_NEUTRAL,
                          )}
                        >
                          Automática
                        </Badge>
                      )}
                    </div>
                    {metrica.fuente === "auto" && (
                      <div className="text-[10px] text-slate-500 tabular-nums">
                        {actual?.updated_at
                          ? `Último cálculo: ${formatearFechaHora(actual.updated_at)}`
                          : "Sin cálculo registrado para esta semana"}
                      </div>
                    )}
                    {metrica.descripcion && (
                      <div className="line-clamp-2 text-[11px] text-slate-500">
                        {metrica.descripcion}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-2.5 text-xs text-slate-300">{dueno}</TableCell>
                  <TableCell className="py-2.5 text-xs text-slate-300 tabular-nums">
                    {conUnidad(meta, metrica.unidad)}
                  </TableCell>
                  <TableCell className="py-2.5 text-xs font-medium text-slate-100 tabular-nums">
                    {conUnidad(real, metrica.unidad)}
                  </TableCell>
                  <TableCell className="py-2.5">
                    {estado === "verde" && (
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-2 text-[10px] font-medium",
                          GESTION_BADGE_SUCCESS,
                        )}
                      >
                        {etiquetaEstado(estado)}
                      </Badge>
                    )}
                    {estado === "rojo" && (
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-2 text-[10px] font-medium",
                          GESTION_BADGE_DANGER,
                        )}
                      >
                        {etiquetaEstado(estado)}
                      </Badge>
                    )}
                    {estado === "sin_datos" && (
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 px-2 text-[10px] font-medium",
                          GESTION_BADGE_NEUTRAL,
                        )}
                      >
                        {etiquetaEstado(estado)}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="py-2.5">
                    {tendencia.sentido === "sin_datos" ? (
                      <span className="text-[11px] text-slate-500">Sin dato</span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        {tendencia.sentido === "sube" && (
                          <ArrowUpRight
                            className={cn(
                              "h-3.5 w-3.5",
                              tendencia.favorable ? "text-emerald-400" : "text-rose-400",
                            )}
                          />
                        )}
                        {tendencia.sentido === "baja" && (
                          <ArrowDownRight
                            className={cn(
                              "h-3.5 w-3.5",
                              tendencia.favorable ? "text-emerald-400" : "text-rose-400",
                            )}
                          />
                        )}
                        {tendencia.sentido === "igual" && (
                          <Minus className="h-3.5 w-3.5 text-slate-500" />
                        )}
                        <span
                          className={cn(
                            "text-[11px] tabular-nums",
                            tendencia.favorable === null
                              ? "text-slate-400"
                              : tendencia.favorable
                                ? "text-emerald-300"
                                : "text-rose-300",
                          )}
                        >
                          {tendencia.sentido === "igual"
                            ? "Sin cambio"
                            : `${tendencia.favorable ? "Mejor" : "Peor"} (${
                                tendencia.diferencia !== null && tendencia.diferencia > 0 ? "+" : ""
                              }${formatearNumero(tendencia.diferencia)})`}
                        </span>
                      </div>
                    )}
                  </TableCell>
                  {puedeEditar && (
                    <TableCell className="py-2.5">
                      <div className="flex justify-end gap-1">
                        {estado === "rojo" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onCrearIssue(metrica)}
                            className={cn(
                              GESTION_BUTTON_OUTLINE,
                              "h-7 px-2 text-[11px]",
                            )}
                          >
                            Crear Issue
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => onEditarMetrica(metrica)}
                          title="Editar métrica"
                          className={cn(GESTION_BUTTON_GHOST, "h-7 w-7 p-0")}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span className="sr-only">Editar métrica</span>
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

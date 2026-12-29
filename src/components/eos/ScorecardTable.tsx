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
  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Métrica</TableHead>
            <TableHead>Dueño</TableHead>
            <TableHead>Meta</TableHead>
            <TableHead>Real</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Tendencia vs. semana anterior</TableHead>
            {puedeEditar && <TableHead className="text-right">Acciones</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {metricas.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={puedeEditar ? 7 : 6}
                className="py-6 text-center text-sm text-muted-foreground"
              >
                No hay métricas activas para el filtro seleccionado.
              </TableCell>
            </TableRow>
          ) : (
            metricas.map((metrica) => {
              const valorSemana = valores[metrica.id];
              const actual = valorSemana?.actual;
              const anterior = valorSemana?.anterior;
              const meta = actual?.meta ?? metrica.meta ?? null;
              const real = actual?.valor ?? null;
              const estado = evaluarEstado(metrica.direccion, meta, real);
              const tendencia = calcularTendencia(metrica.direccion, real, anterior?.valor ?? null);
              const dueno = metrica.owner?.full_name || metrica.owner?.username || "Sin asignar";

              return (
                <TableRow key={metrica.id}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{metrica.nombre}</span>
                      {metrica.fuente === "auto" && (
                        <Badge variant="secondary">Automática</Badge>
                      )}
                    </div>
                    {metrica.fuente === "auto" && (
                      <div className="text-xs text-muted-foreground">
                        {actual?.updated_at
                          ? `Último cálculo: ${formatearFechaHora(actual.updated_at)}`
                          : "Sin cálculo registrado para esta semana"}
                      </div>
                    )}
                    {metrica.descripcion && (
                      <div className="line-clamp-2 text-xs text-muted-foreground">
                        {metrica.descripcion}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>{dueno}</TableCell>
                  <TableCell>{conUnidad(meta, metrica.unidad)}</TableCell>
                  <TableCell>{conUnidad(real, metrica.unidad)}</TableCell>
                  <TableCell>
                    {estado === "verde" && (
                      <Badge className="border-transparent bg-emerald-600 text-white hover:bg-emerald-600">
                        {etiquetaEstado(estado)}
                      </Badge>
                    )}
                    {estado === "rojo" && (
                      <Badge variant="destructive">{etiquetaEstado(estado)}</Badge>
                    )}
                    {estado === "sin_datos" && (
                      <Badge variant="outline">{etiquetaEstado(estado)}</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {tendencia.sentido === "sin_datos" ? (
                      <span className="text-sm text-muted-foreground">Sin dato</span>
                    ) : (
                      <div className="flex items-center gap-2">
                        {tendencia.sentido === "sube" && (
                          <ArrowUpRight
                            className={`h-4 w-4 ${
                              tendencia.favorable
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-destructive"
                            }`}
                          />
                        )}
                        {tendencia.sentido === "baja" && (
                          <ArrowDownRight
                            className={`h-4 w-4 ${
                              tendencia.favorable
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-destructive"
                            }`}
                          />
                        )}
                        {tendencia.sentido === "igual" && (
                          <Minus className="h-4 w-4 text-muted-foreground" />
                        )}
                        <span
                          className={`text-sm ${
                            tendencia.favorable === null
                              ? "text-muted-foreground"
                              : tendencia.favorable
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-destructive"
                          }`}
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
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        {estado === "rojo" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => onCrearIssue(metrica)}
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
                        >
                          <Pencil className="h-4 w-4" />
                          <span className="sr-only">Editar métrica</span>
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );
}

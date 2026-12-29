import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EosMetrica, EosValorSemana } from "@/types/eos";
import { formatearFechaCorta } from "@/lib/eos";

export interface FilaCapturaSemana {
  metrica_id: string;
  meta: number | null;
  real: number | null;
}

interface ScorecardCaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semana: string;
  metricas: EosMetrica[];
  valoresSemana: Record<string, EosValorSemana | undefined>;
  guardando?: boolean;
  onGuardar: (filas: FilaCapturaSemana[]) => Promise<void> | void;
}

interface BorradorFila {
  meta: string;
  real: string;
}

function aTexto(valor: number | null | undefined): string {
  return valor === null || valor === undefined ? "" : String(valor);
}

export function ScorecardCaptureDialog({
  open,
  onOpenChange,
  semana,
  metricas,
  valoresSemana,
  guardando = false,
  onGuardar,
}: ScorecardCaptureDialogProps) {
  const [borradores, setBorradores] = useState<Record<string, BorradorFila>>(() => {
    const inicial: Record<string, BorradorFila> = {};
    for (const metrica of metricas) {
      const valor = valoresSemana[metrica.id];
      const meta = valor?.meta ?? metrica.meta;
      const real = valor?.valor ?? null;
      inicial[metrica.id] = { meta: aTexto(meta), real: aTexto(real) };
    }
    return inicial;
  });
  const [error, setError] = useState("");

  const ordenadas = useMemo(
    () => [...metricas].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)),
    [metricas],
  );

  const actualizar = (metricaId: string, campo: keyof BorradorFila, valor: string) => {
    setBorradores((previo) => ({
      ...previo,
      [metricaId]: {
        meta: previo[metricaId]?.meta ?? "",
        real: previo[metricaId]?.real ?? "",
        [campo]: valor,
      },
    }));
    if (error) setError("");
  };

  const interpretarNumero = (texto: string): number | null | "invalido" => {
    const limpio = texto.trim().replace(",", ".");
    if (limpio === "") return null;
    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : "invalido";
  };

  const manejarGuardar = async () => {
    const filas: FilaCapturaSemana[] = [];
    for (const metrica of ordenadas) {
      const borrador = borradores[metrica.id] ?? { meta: "", real: "" };
      const meta = interpretarNumero(borrador.meta);
      const real = interpretarNumero(borrador.real);
      if (meta === "invalido" || real === "invalido") {
        setError(`Revisa los números capturados para "${metrica.nombre}".`);
        return;
      }
      filas.push({ metrica_id: metrica.id, meta, real });
    }
    try {
      await onGuardar(filas);
    } catch {
      // El error se notifica desde la página.
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Capturar semana</DialogTitle>
          <DialogDescription>
            Semana del lunes {formatearFechaCorta(semana)}. Captura la meta y el valor real de
            todas las métricas activas en una sola pantalla.
          </DialogDescription>
        </DialogHeader>

        {ordenadas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay métricas activas para capturar. Crea o activa una métrica desde el Scorecard.
          </p>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Métrica</TableHead>
                  <TableHead className="w-[160px]">Meta</TableHead>
                  <TableHead className="w-[160px]">Real</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ordenadas.map((metrica) => {
                  const borrador = borradores[metrica.id] ?? { meta: "", real: "" };
                  return (
                    <TableRow key={metrica.id}>
                      <TableCell>
                        <div className="font-medium">{metrica.nombre}</div>
                        {metrica.unidad && (
                          <div className="text-xs text-muted-foreground">
                            Unidad: {metrica.unidad}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="any"
                          value={borrador.meta}
                          disabled={guardando}
                          onChange={(e) => actualizar(metrica.id, "meta", e.target.value)}
                          aria-label={`Meta de ${metrica.nombre}`}
                        />
                      </TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="any"
                          value={borrador.real}
                          disabled={guardando}
                          onChange={(e) => actualizar(metrica.id, "real", e.target.value)}
                          aria-label={`Real de ${metrica.nombre}`}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={guardando}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={() => void manejarGuardar()}
            disabled={guardando || ordenadas.length === 0}
          >
            {guardando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Guardar semana
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

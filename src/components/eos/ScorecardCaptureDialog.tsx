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
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_DIALOG_BODY,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_FOOTER,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
  GESTION_INPUT,
} from "@/components/gestion/gestionStyles";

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
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-3xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={GESTION_DIALOG_TITLE}>Capturar semana</DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Semana del lunes {formatearFechaCorta(semana)}. Captura meta y valor real de todas las
            métricas activas.
          </DialogDescription>
        </DialogHeader>

        <div className={GESTION_DIALOG_BODY}>
          {ordenadas.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-slate-500">
              No hay métricas activas para capturar. Crea o activa una métrica desde el Scorecard.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-white/[0.06]">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/[0.06] hover:bg-transparent">
                    <TableHead className="h-8 text-[10px] uppercase tracking-wider text-slate-500">
                      Métrica
                    </TableHead>
                    <TableHead className="h-8 w-[150px] text-[10px] uppercase tracking-wider text-slate-500">
                      Meta
                    </TableHead>
                    <TableHead className="h-8 w-[150px] text-[10px] uppercase tracking-wider text-slate-500">
                      Real
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ordenadas.map((metrica) => {
                    const borrador = borradores[metrica.id] ?? { meta: "", real: "" };
                    return (
                      <TableRow
                        key={metrica.id}
                        className="border-white/[0.06] hover:bg-white/[0.02]"
                      >
                        <TableCell className="py-2">
                          <div className="text-xs font-medium text-slate-200">
                            {metrica.nombre}
                          </div>
                          {metrica.unidad && (
                            <div className="text-[10px] text-slate-500">
                              Unidad: {metrica.unidad}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="py-2">
                          <Input
                            type="number"
                            step="any"
                            value={borrador.meta}
                            disabled={guardando}
                            onChange={(e) => actualizar(metrica.id, "meta", e.target.value)}
                            aria-label={`Meta de ${metrica.nombre}`}
                            className={cn(GESTION_INPUT, "h-8 tabular-nums")}
                          />
                        </TableCell>
                        <TableCell className="py-2">
                          <Input
                            type="number"
                            step="any"
                            value={borrador.real}
                            disabled={guardando}
                            onChange={(e) => actualizar(metrica.id, "real", e.target.value)}
                            aria-label={`Real de ${metrica.nombre}`}
                            className={cn(GESTION_INPUT, "h-8 tabular-nums")}
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {error && <p className="text-[11px] text-rose-400">{error}</p>}
        </div>

        <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={guardando}
            className={GESTION_BUTTON_OUTLINE}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void manejarGuardar()}
            disabled={guardando || ordenadas.length === 0}
            className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
          >
            {guardando && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Guardar semana
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { eosIaService } from "@/services/eosIaService";

interface L10ResumenIaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  minutaId: string | null;
}

export function L10ResumenIaDialog({ open, onOpenChange, minutaId }: L10ResumenIaDialogProps) {
  const consulta = useQuery({
    queryKey: ["eos-ia-resumen-l10", minutaId],
    queryFn: () => eosIaService.resumenL10(minutaId as string),
    enabled: open && Boolean(minutaId),
    retry: 1,
  });

  const resultado = consulta.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Resumen de la L10 con IA
          </DialogTitle>
          <DialogDescription>
            Resumen de la minuta con acuerdos, issues y to-dos detectados. El contenido es una
            propuesta de la IA; revisa antes de usarlo.
          </DialogDescription>
        </DialogHeader>

        {consulta.isLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Analizando la minuta…
          </div>
        ) : consulta.error ? (
          <div className="flex items-start gap-2 rounded-md border border-destructive p-3 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>No se pudo generar el resumen: {(consulta.error as Error).message}</span>
          </div>
        ) : resultado ? (
          <div className="space-y-4 text-sm">
            <section className="space-y-1">
              <h3 className="font-semibold">Resumen</h3>
              <p className="whitespace-pre-line text-muted-foreground">
                {resultado.resumen || "Sin resumen disponible."}
              </p>
            </section>

            <section className="space-y-2">
              <h3 className="font-semibold">Acuerdos ({resultado.acuerdos.length})</h3>
              {resultado.acuerdos.length === 0 ? (
                <p className="text-muted-foreground">Sin acuerdos detectados.</p>
              ) : (
                <ul className="list-disc space-y-1 pl-5">
                  {resultado.acuerdos.map((acuerdo, indice) => (
                    <li key={`${acuerdo.titulo}-${indice}`}>
                      <span className="font-medium">{acuerdo.titulo}</span>
                      {acuerdo.responsable ? ` · ${acuerdo.responsable}` : ""}
                      {acuerdo.estado ? ` · ${acuerdo.estado}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="font-semibold">Issues ({resultado.issues.length})</h3>
              {resultado.issues.length === 0 ? (
                <p className="text-muted-foreground">Sin issues detectados.</p>
              ) : (
                <ul className="list-disc space-y-2 pl-5">
                  {resultado.issues.map((issue, indice) => (
                    <li key={`${issue.titulo}-${indice}`}>
                      <span className="font-medium">{issue.titulo}</span>
                      {issue.prioridad ? ` · Prioridad ${issue.prioridad}` : ""}
                      {issue.estado ? ` · ${issue.estado}` : ""}
                      {issue.descripcion && (
                        <p className="text-muted-foreground">{issue.descripcion}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="space-y-2">
              <h3 className="font-semibold">To-Dos ({resultado.to_dos.length})</h3>
              {resultado.to_dos.length === 0 ? (
                <p className="text-muted-foreground">Sin to-dos detectados.</p>
              ) : (
                <ul className="list-disc space-y-1 pl-5">
                  {resultado.to_dos.map((todo, indice) => (
                    <li key={`${todo.descripcion}-${indice}`}>
                      <span className="font-medium">{todo.descripcion}</span>
                      {todo.responsable ? ` · ${todo.responsable}` : ""}
                      {todo.fecha_limite ? ` · ${todo.fecha_limite}` : ""}
                      {todo.estado ? ` · ${todo.estado}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {resultado.modelo && (
              <p className="text-xs text-muted-foreground">Modelo: {resultado.modelo}</p>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => void consulta.refetch()}
            disabled={consulta.isFetching || !minutaId}
          >
            {consulta.isFetching ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Regenerar
          </Button>
          <Button type="button" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

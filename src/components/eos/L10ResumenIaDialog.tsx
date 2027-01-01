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
import { cn } from "@/lib/utils";
import {
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_FOOTER,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
} from "@/components/gestion/gestionStyles";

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
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-3xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={cn(GESTION_DIALOG_TITLE, "flex items-center gap-2")}>
            <Sparkles className="h-4 w-4 text-indigo-400" />
            Resumen de la L10 con IA
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Propuesta de la IA con acuerdos, issues y to-dos detectados. Revisa antes de usarlo.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {consulta.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analizando la minuta…
            </div>
          ) : consulta.error ? (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-rose-200">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>No se pudo generar el resumen: {(consulta.error as Error).message}</span>
            </div>
          ) : resultado ? (
            <>
              <section className="space-y-1">
                <h3 className="font-semibold text-slate-200">Resumen</h3>
                <p className="whitespace-pre-line leading-relaxed text-slate-400">
                  {resultado.resumen || "Sin resumen disponible."}
                </p>
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-200">
                  Acuerdos <span className="tabular-nums text-slate-500">
                    ({resultado.acuerdos.length})
                  </span>
                </h3>
                {resultado.acuerdos.length === 0 ? (
                  <p className="text-slate-500">Sin acuerdos detectados.</p>
                ) : (
                  <ul className="list-disc space-y-1 pl-4 text-slate-400">
                    {resultado.acuerdos.map((acuerdo, indice) => (
                      <li key={`${acuerdo.titulo}-${indice}`}>
                        <span className="font-medium text-slate-300">{acuerdo.titulo}</span>
                        {acuerdo.responsable ? ` · ${acuerdo.responsable}` : ""}
                        {acuerdo.estado ? ` · ${acuerdo.estado}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-200">
                  Issues <span className="tabular-nums text-slate-500">
                    ({resultado.issues.length})
                  </span>
                </h3>
                {resultado.issues.length === 0 ? (
                  <p className="text-slate-500">Sin issues detectados.</p>
                ) : (
                  <ul className="list-disc space-y-2 pl-4 text-slate-400">
                    {resultado.issues.map((issue, indice) => (
                      <li key={`${issue.titulo}-${indice}`}>
                        <span className="font-medium text-slate-300">{issue.titulo}</span>
                        {issue.prioridad ? ` · Prioridad ${issue.prioridad}` : ""}
                        {issue.estado ? ` · ${issue.estado}` : ""}
                        {issue.descripcion && (
                          <p className="text-slate-500">{issue.descripcion}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-1.5">
                <h3 className="font-semibold text-slate-200">
                  To-Dos <span className="tabular-nums text-slate-500">
                    ({resultado.to_dos.length})
                  </span>
                </h3>
                {resultado.to_dos.length === 0 ? (
                  <p className="text-slate-500">Sin to-dos detectados.</p>
                ) : (
                  <ul className="list-disc space-y-1 pl-4 text-slate-400">
                    {resultado.to_dos.map((todo, indice) => (
                      <li key={`${todo.descripcion}-${indice}`}>
                        <span className="font-medium text-slate-300">{todo.descripcion}</span>
                        {todo.responsable ? ` · ${todo.responsable}` : ""}
                        {todo.fecha_limite ? ` · ${todo.fecha_limite}` : ""}
                        {todo.estado ? ` · ${todo.estado}` : ""}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {resultado.modelo && (
                <p className="text-[10px] text-slate-500">Modelo: {resultado.modelo}</p>
              )}
            </>
          ) : null}
        </div>

        <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void consulta.refetch()}
            disabled={consulta.isFetching || !minutaId}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            {consulta.isFetching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Regenerar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
            className={GESTION_BUTTON_PRIMARY}
          >
            Cerrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

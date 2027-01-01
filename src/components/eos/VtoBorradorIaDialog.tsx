import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { eosIaService } from "@/services/eosIaService";
import type { EosVtoBorradorIa } from "@/types/eos";
import type { VtoFormValues } from "@/schemas/eosSchema";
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
  GESTION_LABEL,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

interface VtoBorradorIaDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAplicar: (borrador: VtoFormValues) => void;
}

function textoCorto(valor: string): string {
  const limpio = valor.trim();
  return limpio || "Sin definir";
}

export function VtoBorradorIaDialog({ open, onOpenChange, onAplicar }: VtoBorradorIaDialogProps) {
  const [notas, setNotas] = useState("");
  const [resultado, setResultado] = useState<EosVtoBorradorIa | null>(null);

  const manejarCambioOpen = (abierto: boolean) => {
    if (!abierto) setResultado(null);
    onOpenChange(abierto);
  };

  const mutation = useMutation({
    mutationFn: (texto: string) => eosIaService.borradorVto(texto),
    onSuccess: (respuesta) => {
      setResultado(respuesta.borrador);
      toast.success("Borrador del V/TO generado");
    },
    onError: (err: Error) => {
      toast.error(`No se pudo generar el borrador: ${err.message}`);
    },
  });

  const generar = () => {
    const texto = notas.trim();
    if (!texto) {
      toast.error("Captura las notas de la sesión para generar el borrador.");
      return;
    }
    mutation.mutate(texto);
  };

  const aplicar = () => {
    if (!resultado) return;
    const borrador: VtoFormValues = {
      ...resultado,
      estrategia_mercado: {
        ...resultado.estrategia_mercado,
        diferenciadores: [...resultado.estrategia_mercado.diferenciadores],
      },
    };
    onAplicar(borrador);
    manejarCambioOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={manejarCambioOpen}>
      <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-3xl")}>
        <DialogHeader className={GESTION_DIALOG_HEADER}>
          <DialogTitle className={cn(GESTION_DIALOG_TITLE, "flex items-center gap-2")}>
            <Sparkles className="h-4 w-4 text-indigo-400" />
            Borrador del V/TO con IA
          </DialogTitle>
          <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
            Pega las notas de la sesión y revisa la propuesta antes de guardar o aprobar.
          </DialogDescription>
        </DialogHeader>

        <div className={cn(GESTION_DIALOG_BODY, "space-y-3")}>
          <div className="space-y-1.5">
            <label htmlFor="vto-notas-ia" className={GESTION_LABEL}>
              Notas de la sesión
            </label>
            <Textarea
              id="vto-notas-ia"
              value={notas}
              onChange={(evento) => setNotas(evento.target.value)}
              rows={6}
              maxLength={20000}
              disabled={mutation.isPending}
              placeholder="Valores, propósito, mercado, diferenciadores, plan a un año, Rocas, Issues…"
              className={GESTION_TEXTAREA}
            />
          </div>

          {resultado && (
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs">
              <div>
                <p className="font-medium text-slate-200">Valores centrales</p>
                <p className="whitespace-pre-line text-slate-400">
                  {textoCorto(resultado.valores_centrales)}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="font-medium text-slate-200">Enfoque central</p>
                  <p className="whitespace-pre-line text-slate-400">
                    {textoCorto(resultado.enfoque_central)}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-200">Meta a 10 años</p>
                  <p className="whitespace-pre-line text-slate-400">
                    {textoCorto(resultado.meta_10_anios)}
                  </p>
                </div>
              </div>
              <div>
                <p className="font-medium text-slate-200">Estrategia de mercado</p>
                <p className="text-slate-400">
                  Mercado: {textoCorto(resultado.estrategia_mercado.mercado_objetivo)}
                </p>
                <p className="text-slate-400">
                  Diferenciadores:{" "}
                  {resultado.estrategia_mercado.diferenciadores.filter(Boolean).join(" · ") ||
                    "Sin definir"}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="font-medium text-slate-200">Imagen a 3 años</p>
                  <p className="whitespace-pre-line text-slate-400">
                    {textoCorto(resultado.imagen_3_anios)}
                  </p>
                </div>
                <div>
                  <p className="font-medium text-slate-200">Plan a 1 año</p>
                  <p className="whitespace-pre-line text-slate-400">
                    {textoCorto(resultado.plan_1_anio)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex flex-wrap gap-2")}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => manejarCambioOpen(false)}
            disabled={mutation.isPending}
            className={GESTION_BUTTON_OUTLINE}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={generar}
            disabled={mutation.isPending}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            {mutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {resultado ? "Regenerar" : "Generar borrador"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={aplicar}
            disabled={!resultado || mutation.isPending}
            className={GESTION_BUTTON_PRIMARY}
          >
            Aplicar al V/TO
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

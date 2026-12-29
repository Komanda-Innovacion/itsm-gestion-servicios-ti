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
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Borrador del V/TO con IA
          </DialogTitle>
          <DialogDescription>
            Pega las notas de la sesión y la IA propondrá un V/TO estructurado. Revisa y ajusta
            antes de guardar o aprobar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="vto-notas-ia" className="text-sm font-medium">
              Notas de la sesión
            </label>
            <Textarea
              id="vto-notas-ia"
              value={notas}
              onChange={(evento) => setNotas(evento.target.value)}
              rows={7}
              maxLength={20000}
              disabled={mutation.isPending}
              placeholder="Valores, propósito, mercado, diferenciadores, plan a un año, Rocks, Issues…"
            />
          </div>

          {resultado && (
            <div className="space-y-3 rounded-md border bg-muted/30 p-4 text-sm">
              <div>
                <p className="font-medium">Valores centrales</p>
                <p className="whitespace-pre-line text-muted-foreground">
                  {textoCorto(resultado.valores_centrales)}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="font-medium">Enfoque central</p>
                  <p className="whitespace-pre-line text-muted-foreground">
                    {textoCorto(resultado.enfoque_central)}
                  </p>
                </div>
                <div>
                  <p className="font-medium">Meta a 10 años</p>
                  <p className="whitespace-pre-line text-muted-foreground">
                    {textoCorto(resultado.meta_10_anios)}
                  </p>
                </div>
              </div>
              <div>
                <p className="font-medium">Estrategia de mercado</p>
                <p className="text-muted-foreground">
                  Mercado: {textoCorto(resultado.estrategia_mercado.mercado_objetivo)}
                </p>
                <p className="text-muted-foreground">
                  Diferenciadores:{" "}
                  {resultado.estrategia_mercado.diferenciadores.filter(Boolean).join(" · ") ||
                    "Sin definir"}
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="font-medium">Imagen a 3 años</p>
                  <p className="whitespace-pre-line text-muted-foreground">
                    {textoCorto(resultado.imagen_3_anios)}
                  </p>
                </div>
                <div>
                  <p className="font-medium">Plan a 1 año</p>
                  <p className="whitespace-pre-line text-muted-foreground">
                    {textoCorto(resultado.plan_1_anio)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => manejarCambioOpen(false)}
            disabled={mutation.isPending}
          >
            Cancelar
          </Button>
          <Button type="button" variant="outline" onClick={generar} disabled={mutation.isPending}>
            {mutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 h-4 w-4" />
            )}
            {resultado ? "Regenerar" : "Generar borrador"}
          </Button>
          <Button type="button" onClick={aplicar} disabled={!resultado || mutation.isPending}>
            Aplicar al V/TO
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

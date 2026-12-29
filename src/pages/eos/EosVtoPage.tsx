import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, History, Printer, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { VtoEditor } from "@/components/eos/VtoEditor";
import { VtoPrintView } from "@/components/eos/VtoPrintView";
import { VtoBorradorIaDialog } from "@/components/eos/VtoBorradorIaDialog";
import { eosVtoService } from "@/services/eosVtoService";
import type { VtoFormValues } from "@/schemas/eosSchema";
import type { EosVto } from "@/types/eos";
import { formatearFechaHora } from "@/lib/eos";

const EOS_VTO_QUERY_KEY = ["eos-vto"] as const;

export default function EosVtoPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [versionSeleccionada, setVersionSeleccionada] = useState<EosVto | null>(null);
  const [borradorIa, setBorradorIa] = useState<VtoFormValues | null>(null);
  const [borradorDialogAbierto, setBorradorDialogAbierto] = useState(false);

  const {
    data: versiones = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: EOS_VTO_QUERY_KEY,
    queryFn: () => eosVtoService.fetchVersiones(),
  });

  const vigente = versiones.find((version) => version.vigente) ?? null;
  const anteriores = versiones.filter((version) => !version.vigente);

  const guardarMutation = useMutation({
    mutationFn: (datos: VtoFormValues) => eosVtoService.guardarVigente(datos),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EOS_VTO_QUERY_KEY });
      setBorradorIa(null);
      toast.success("V/TO guardado correctamente");
    },
    onError: (err: Error) => {
      toast.error(`No se pudo guardar el V/TO: ${err.message}`);
    },
  });

  const aprobarMutation = useMutation({
    mutationFn: (datos: VtoFormValues) => eosVtoService.aprobarVto(datos),
    onSuccess: (nuevaVersion) => {
      queryClient.invalidateQueries({ queryKey: EOS_VTO_QUERY_KEY });
      toast.success(`V/TO aprobado como versión ${nuevaVersion.version}`);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo aprobar el V/TO: ${err.message}`);
    },
  });

  return (
    <div className="space-y-6">
      <div className="eos-vto-screen space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="type-page-title">V/TO</h1>
            <p className="text-muted-foreground">
              Vision/Traction Organizer: visión, enfoque, estrategia y plan de la organización.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={!vigente}
              onClick={() => window.print()}
              title={
                vigente
                  ? "Imprimir o guardar el V/TO vigente en PDF (una página)"
                  : "Guarda o aprueba un V/TO para imprimirlo"
              }
            >
              <Printer className="mr-2 h-4 w-4" />
              Imprimir
            </Button>
            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setBorradorDialogAbierto(true)}
              >
                <Sparkles className="mr-2 h-4 w-4" />
                Borrador con IA
              </Button>
            )}
          </div>
        </div>

        {error && (
          <Card className="border-destructive">
            <CardContent className="p-4 text-sm text-destructive">
              No se pudo cargar el V/TO: {(error as Error).message}
            </CardContent>
          </Card>
        )}

        {isLoading ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">Cargando V/TO...</CardContent>
          </Card>
        ) : (
          <VtoEditor
            key={vigente?.id ?? "nuevo"}
            vto={vigente}
            puedeEditar={isAdmin}
            valoresIniciales={borradorIa}
            guardando={guardarMutation.isPending}
            aprobando={aprobarMutation.isPending}
            onGuardar={async (datos) => {
              await guardarMutation.mutateAsync(datos);
            }}
            onAprobar={async (datos) => {
              await aprobarMutation.mutateAsync(datos);
            }}
          />
        )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />
            Historial de versiones
          </CardTitle>
        </CardHeader>
        <CardContent>
          {anteriores.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Aún no hay versiones anteriores. Al aprobar el V/TO se conservarán aquí las versiones
              previas en modo de solo lectura.
            </p>
          ) : (
            <div className="space-y-2">
              {anteriores.map((version) => (
                <div
                  key={version.id}
                  className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">Versión {version.version}</Badge>
                      <span className="text-sm text-muted-foreground">
                        {version.aprobado_en
                          ? `Aprobada el ${formatearFechaHora(version.aprobado_en)}`
                          : "Sin fecha de aprobación"}
                      </span>
                    </div>
                    {version.enfoque_central && (
                      <p className="line-clamp-1 text-sm text-muted-foreground">
                        {version.enfoque_central}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setVersionSeleccionada(version)}
                  >
                    <Eye className="mr-2 h-4 w-4" />
                    Ver versión
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(versionSeleccionada)}
        onOpenChange={(abierto) => {
          if (!abierto) setVersionSeleccionada(null);
        }}
      >
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              V/TO versión {versionSeleccionada?.version ?? ""} (solo lectura)
            </DialogTitle>
            <DialogDescription>
              {versionSeleccionada?.aprobado_en
                ? `Aprobada el ${formatearFechaHora(versionSeleccionada.aprobado_en)}`
                : "Versión histórica sin fecha de aprobación"}
            </DialogDescription>
          </DialogHeader>
          {versionSeleccionada && (
            <VtoEditor vto={versionSeleccionada} readOnly puedeEditar={false} />
          )}
        </DialogContent>
      </Dialog>
      </div>

      <VtoPrintView vto={vigente} />

      <VtoBorradorIaDialog
        open={borradorDialogAbierto}
        onOpenChange={setBorradorDialogAbierto}
        onAplicar={(borrador) => {
          setBorradorIa(borrador);
          toast.success("Borrador aplicado al formulario. Revisa y guarda el V/TO.");
        }}
      />
    </div>
  );
}

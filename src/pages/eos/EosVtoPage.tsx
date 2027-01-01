import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, History, Printer, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { EosTabs } from "@/components/eos/EosTabs";
import { eosVtoService } from "@/services/eosVtoService";
import type { VtoFormValues } from "@/schemas/eosSchema";
import type { EosVto } from "@/types/eos";
import { formatearFechaHora } from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_NEUTRAL,
  GESTION_BUTTON_OUTLINE,
  GESTION_CARD,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
  GESTION_EMPTY,
  GESTION_SURFACE,
  GESTION_TABS_LIST,
  GESTION_TAB_TRIGGER,
} from "@/components/gestion/gestionStyles";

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
    refetch,
    isFetching,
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
    <div className={GESTION_SURFACE}>
      <div className="eos-vto-screen space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Visión / VTO</h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Vision/Traction Organizer: visión, enfoque, estrategia y plan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", isFetching && "animate-spin")} />
              Actualizar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!vigente}
              onClick={() => window.print()}
              title={
                vigente
                  ? "Imprimir o guardar el V/TO vigente en PDF (una página)"
                  : "Guarda o aprueba un V/TO para imprimirlo"
              }
              className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
            >
              <Printer className="h-3.5 w-3.5" />
              Imprimir
            </Button>
            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setBorradorDialogAbierto(true)}
                className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Borrador con IA
              </Button>
            )}
          </div>
        </div>

        <EosTabs />

        {error && (
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            No se pudo cargar el V/TO: {(error as Error).message}
          </div>
        )}

        {isLoading ? (
          <div className={cn(GESTION_CARD, "space-y-3 p-5")}>
            <Skeleton className="h-5 w-40 bg-white/[0.04]" />
            <Skeleton className="h-24 w-full bg-white/[0.04]" />
            <Skeleton className="h-24 w-full bg-white/[0.04]" />
          </div>
        ) : (
          <Tabs defaultValue="editor" className="space-y-3">
            <TabsList className={GESTION_TABS_LIST}>
              <TabsTrigger value="editor" className={GESTION_TAB_TRIGGER}>
                Editor
              </TabsTrigger>
              <TabsTrigger value="historial" className={GESTION_TAB_TRIGGER}>
                <History className="h-3.5 w-3.5" />
                Historial <span className="tabular-nums">({anteriores.length})</span>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="editor" className="mt-0">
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
            </TabsContent>

            <TabsContent value="historial" className="mt-0">
              <div className={cn(GESTION_CARD, "p-4")}>
                {anteriores.length === 0 ? (
                  <div className={GESTION_EMPTY}>
                    <History className="h-6 w-6 text-slate-500" />
                    <p className="text-xs text-slate-400">
                      Aún no hay versiones anteriores. Al aprobar el V/TO se conservarán aquí en
                      modo de solo lectura.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {anteriores.map((version) => (
                      <div
                        key={version.id}
                        className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant="outline"
                              className={cn(
                                "h-5 px-2 text-[10px] font-medium",
                                GESTION_BADGE_NEUTRAL,
                              )}
                            >
                              Versión <span className="tabular-nums">{version.version}</span>
                            </Badge>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {version.aprobado_en
                                ? `Aprobada el ${formatearFechaHora(version.aprobado_en)}`
                                : "Sin fecha de aprobación"}
                            </span>
                          </div>
                          {version.enfoque_central && (
                            <p className="line-clamp-1 text-xs text-slate-400">
                              {version.enfoque_central}
                            </p>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setVersionSeleccionada(version)}
                          className={cn(GESTION_BUTTON_OUTLINE, "shrink-0 gap-1.5")}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Ver versión
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        )}

        <Dialog
          open={Boolean(versionSeleccionada)}
          onOpenChange={(abierto) => {
            if (!abierto) setVersionSeleccionada(null);
          }}
        >
          <DialogContent className={cn(GESTION_DIALOG_CONTENT, "sm:max-w-3xl")}>
            <DialogHeader className={GESTION_DIALOG_HEADER}>
              <DialogTitle className={GESTION_DIALOG_TITLE}>
                V/TO versión{" "}
                <span className="tabular-nums">{versionSeleccionada?.version ?? ""}</span> (solo
                lectura)
              </DialogTitle>
              <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
                {versionSeleccionada?.aprobado_en
                  ? `Aprobada el ${formatearFechaHora(versionSeleccionada.aprobado_en)}`
                  : "Versión histórica sin fecha de aprobación"}
              </DialogDescription>
            </DialogHeader>
            <div className={cn(GESTION_CARD, "m-4 max-h-[70vh] overflow-y-auto bg-[#0B0E14] p-4")}>
              {versionSeleccionada && (
                <VtoEditor vto={versionSeleccionada} readOnly puedeEditar={false} />
              )}
            </div>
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

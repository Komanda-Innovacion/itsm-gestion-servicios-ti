import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { RockCard } from "@/components/eos/RockCard";
import { RockDialog } from "@/components/eos/RockDialog";
import { EosTabs } from "@/components/eos/EosTabs";
import { eosRockService } from "@/services/eosRockService";
import { listarPerfilesEos } from "@/services/eosCommon";
import type { RockFormValues } from "@/schemas/eosSchema";
import type { EosRock } from "@/types/eos";
import {
  formatearFechaISO,
  opcionesTrimestre,
  trimestreActual,
} from "@/lib/eos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_NEUTRAL,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_DIALOG_BODY,
  GESTION_DIALOG_CONTENT,
  GESTION_DIALOG_DESCRIPTION,
  GESTION_DIALOG_FOOTER,
  GESTION_DIALOG_HEADER,
  GESTION_DIALOG_TITLE,
  GESTION_EMPTY,
  GESTION_LABEL,
  GESTION_SELECT_CONTENT,
  GESTION_SELECT_ITEM,
  GESTION_SELECT_TRIGGER,
  GESTION_SURFACE,
  GESTION_TEXTAREA,
} from "@/components/gestion/gestionStyles";

export default function EosRocksPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [trimestre, setTrimestre] = useState(() => trimestreActual());
  const [dialogAbierto, setDialogAbierto] = useState(false);
  const [rockEditando, setRockEditando] = useState<EosRock | null>(null);
  const [rockHecho, setRockHecho] = useState<EosRock | null>(null);
  const [rockCancelar, setRockCancelar] = useState<EosRock | null>(null);
  const [cumplidoEnFecha, setCumplidoEnFecha] = useState(true);
  const [motivoIncumplimiento, setMotivoIncumplimiento] = useState("");
  const [errorMotivo, setErrorMotivo] = useState("");
  const [motivoCancelacion, setMotivoCancelacion] = useState("");

  const opciones = useMemo(() => {
    const base = opcionesTrimestre(trimestreActual());
    return base.includes(trimestre) ? base : [trimestre, ...base];
  }, [trimestre]);

  const { data: perfiles = [] } = useQuery({
    queryKey: ["eos-perfiles"],
    queryFn: listarPerfilesEos,
  });

  const {
    data: rocks = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["eos-rocks", trimestre],
    queryFn: () => eosRockService.fetchRocks(trimestre),
  });

  const guardarMutation = useMutation({
    mutationFn: async (variables: {
      id?: string;
      valores: RockFormValues;
      crearAcuerdo: boolean;
    }) => {
      if (variables.id) {
        await eosRockService.actualizarRock(variables.id, variables.valores);
        return;
      }
      await eosRockService.crearRock(
        { ...variables.valores, trimestre },
        variables.crearAcuerdo,
      );
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["eos-rocks"] });
      if (variables.crearAcuerdo) {
        queryClient.invalidateQueries({ queryKey: ["acuerdos"] });
      }
      toast.success(variables.id ? "Rock actualizado" : "Rock creado");
      setDialogAbierto(false);
      setRockEditando(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo guardar el Rock: ${err.message}`);
    },
  });

  const marcarHechoMutation = useMutation({
    mutationFn: async (variables: { id: string; motivo: string | null }) => {
      await eosRockService.marcarHecho(variables.id, variables.motivo);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-rocks"] });
      toast.success("Rock marcado como hecho");
      setRockHecho(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo actualizar el Rock: ${err.message}`);
    },
  });

  const cancelarMutation = useMutation({
    mutationFn: async (variables: { id: string; motivo: string | null }) => {
      await eosRockService.cancelarRock(variables.id, variables.motivo);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-rocks"] });
      toast.success("Rock cancelado");
      setRockCancelar(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo cancelar el Rock: ${err.message}`);
    },
  });

  const crearAcuerdoMutation = useMutation({
    mutationFn: (rock: EosRock) => eosRockService.crearAcuerdoParaRock(rock),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["eos-rocks"] });
      queryClient.invalidateQueries({ queryKey: ["acuerdos"] });
      toast.success("Acuerdo creado y vinculado al Rock");
    },
    onError: (err: Error) => {
      toast.error(`No se pudo crear el acuerdo: ${err.message}`);
    },
  });

  const abrirMarcarHecho = (rock: EosRock) => {
    const hoy = formatearFechaISO(new Date());
    const enFecha = !rock.fecha_limite || rock.fecha_limite >= hoy;
    setCumplidoEnFecha(enFecha);
    setMotivoIncumplimiento("");
    setErrorMotivo("");
    setRockHecho(rock);
  };

  const abrirCancelar = (rock: EosRock) => {
    setMotivoCancelacion("");
    setRockCancelar(rock);
  };

  const abrirNuevo = () => {
    setRockEditando(null);
    setDialogAbierto(true);
  };

  const abrirEditar = (rock: EosRock) => {
    setRockEditando(rock);
    setDialogAbierto(true);
  };

  const confirmarMarcarHecho = async () => {
    if (!rockHecho) return;
    const motivo = motivoIncumplimiento.trim();
    if (!cumplidoEnFecha && !motivo) {
      setErrorMotivo("Describe el motivo por el que no se cumplió en la fecha.");
      return;
    }
    await marcarHechoMutation.mutateAsync({
      id: rockHecho.id,
      motivo: cumplidoEnFecha ? null : motivo,
    });
  };

  const confirmarCancelacion = async () => {
    if (!rockCancelar) return;
    await cancelarMutation.mutateAsync({
      id: rockCancelar.id,
      motivo: motivoCancelacion.trim() || null,
    });
  };

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Rocas</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Metas trimestrales con responsable, fecha límite y avance.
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
          {isAdmin && (
            <Button
              type="button"
              size="sm"
              onClick={abrirNuevo}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              <Plus className="h-3.5 w-3.5" /> Nueva Roca
            </Button>
          )}
        </div>
      </div>

      <EosTabs />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={trimestre} onValueChange={setTrimestre}>
          <SelectTrigger className={cn(GESTION_SELECT_TRIGGER, "w-[170px]")}>
            <SelectValue placeholder="Trimestre" />
          </SelectTrigger>
          <SelectContent className={GESTION_SELECT_CONTENT}>
            {opciones.map((opcion) => (
              <SelectItem key={opcion} value={opcion} className={GESTION_SELECT_ITEM}>
                {opcion}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Badge
          variant="outline"
          className={cn("h-5 px-2 text-[10px] font-medium", GESTION_BADGE_NEUTRAL)}
        >
          <span className="tabular-nums">
            {rocks.length} {rocks.length === 1 ? "Roca" : "Rocas"} en {trimestre}
          </span>
        </Badge>
      </div>

      {rocks.length > 7 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-amber-200">Más de 7 Rocas en el trimestre</p>
            <p className="text-[11px] text-amber-200/70">
              Hay <span className="tabular-nums">{rocks.length}</span> Rocas en {trimestre}. Lo
              recomendable es priorizar entre 3 y 7 por trimestre.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          No se pudieron cargar las Rocas: {(error as Error).message}
        </div>
      )}

      {isLoading ? (
        <div className={cn(GESTION_CARD, "flex items-center gap-2 p-6 text-xs text-slate-400")}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Cargando Rocas...
        </div>
      ) : rocks.length === 0 ? (
        <div className={GESTION_EMPTY}>
          <p className="text-sm font-medium text-slate-200">
            No hay Rocas registradas en {trimestre}
          </p>
          <p className="text-xs text-slate-400">Crea la primera Roca para arrancar el trimestre.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rocks.map((rock) => (
            <RockCard
              key={rock.id}
              rock={rock}
              puedeEditar={isAdmin}
              creandoAcuerdo={
                crearAcuerdoMutation.isPending && crearAcuerdoMutation.variables?.id === rock.id
              }
              onEditar={abrirEditar}
              onMarcarHecho={abrirMarcarHecho}
              onCancelar={abrirCancelar}
              onCrearAcuerdo={(item) => crearAcuerdoMutation.mutate(item)}
            />
          ))}
        </div>
      )}

      {dialogAbierto && (
        <RockDialog
          open={dialogAbierto}
          onOpenChange={(abierto) => {
            setDialogAbierto(abierto);
            if (!abierto) setRockEditando(null);
          }}
          rock={rockEditando}
          trimestre={trimestre}
          perfiles={perfiles}
          guardando={guardarMutation.isPending}
          onSubmit={async (valores, crearAcuerdo) => {
            await guardarMutation.mutateAsync({
              id: rockEditando?.id,
              valores,
              crearAcuerdo,
            });
          }}
        />
      )}

      <Dialog
        open={Boolean(rockHecho)}
        onOpenChange={(abierto) => {
          if (!abierto) setRockHecho(null);
        }}
      >
        <DialogContent className={GESTION_DIALOG_CONTENT}>
          <DialogHeader className={GESTION_DIALOG_HEADER}>
            <DialogTitle className={GESTION_DIALOG_TITLE}>Marcar Roca como hecha</DialogTitle>
            <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
              {rockHecho?.titulo}
            </DialogDescription>
          </DialogHeader>
          <div className={GESTION_DIALOG_BODY}>
            <div className="flex items-start gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
              <Checkbox
                id="rock-cumplido-fecha"
                checked={cumplidoEnFecha}
                onCheckedChange={(valor) => {
                  setCumplidoEnFecha(valor === true);
                  if (valor === true) {
                    setErrorMotivo("");
                  }
                }}
                className="mt-0.5 border-white/20 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600"
              />
              <div className="space-y-0.5">
                <label
                  htmlFor="rock-cumplido-fecha"
                  className="cursor-pointer text-xs font-medium text-slate-200"
                >
                  Se cumplió en la fecha comprometida
                </label>
                <p className="text-[11px] text-slate-500">
                  Si no se cumplió en fecha, se pedirá el motivo.
                </p>
              </div>
            </div>

            {!cumplidoEnFecha && (
              <div className="space-y-1.5">
                <label htmlFor="rock-motivo-incumplimiento" className={GESTION_LABEL}>
                  Motivo por el que no se cumplió *
                </label>
                <Textarea
                  id="rock-motivo-incumplimiento"
                  value={motivoIncumplimiento}
                  onChange={(e) => {
                    setMotivoIncumplimiento(e.target.value);
                    if (e.target.value.trim()) setErrorMotivo("");
                  }}
                  rows={3}
                  placeholder="Describe qué impidió cumplir en la fecha"
                  className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
                />
                {errorMotivo && <p className="text-[11px] text-rose-400">{errorMotivo}</p>}
              </div>
            )}
          </div>
          <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRockHecho(null)}
              disabled={marcarHechoMutation.isPending}
              className={GESTION_BUTTON_OUTLINE}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void confirmarMarcarHecho()}
              disabled={marcarHechoMutation.isPending}
              className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
            >
              {marcarHechoMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Marcar hecho
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(rockCancelar)}
        onOpenChange={(abierto) => {
          if (!abierto) setRockCancelar(null);
        }}
      >
        <DialogContent className={GESTION_DIALOG_CONTENT}>
          <DialogHeader className={GESTION_DIALOG_HEADER}>
            <DialogTitle className={GESTION_DIALOG_TITLE}>Cancelar Roca</DialogTitle>
            <DialogDescription className={GESTION_DIALOG_DESCRIPTION}>
              {rockCancelar?.titulo}
            </DialogDescription>
          </DialogHeader>
          <div className={GESTION_DIALOG_BODY}>
            <div className="space-y-1.5">
              <label htmlFor="rock-motivo-cancelacion" className={GESTION_LABEL}>
                Motivo de cancelación (opcional)
              </label>
              <Textarea
                id="rock-motivo-cancelacion"
                value={motivoCancelacion}
                onChange={(e) => setMotivoCancelacion(e.target.value)}
                rows={3}
                placeholder="Describe por qué se cancela esta Roca"
                className={cn(GESTION_TEXTAREA, "min-h-[72px]")}
              />
            </div>
          </div>
          <DialogFooter className={cn(GESTION_DIALOG_FOOTER, "flex gap-2")}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRockCancelar(null)}
              disabled={cancelarMutation.isPending}
              className={GESTION_BUTTON_OUTLINE}
            >
              Volver
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={() => void confirmarCancelacion()}
              disabled={cancelarMutation.isPending}
              className="gap-1.5 bg-rose-600 text-white hover:bg-rose-500"
            >
              {cancelarMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Cancelar Roca
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

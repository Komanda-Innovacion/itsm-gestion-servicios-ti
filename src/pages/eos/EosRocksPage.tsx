import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { eosRockService } from "@/services/eosRockService";
import { listarPerfilesEos } from "@/services/eosCommon";
import type { RockFormValues } from "@/schemas/eosSchema";
import type { EosRock } from "@/types/eos";
import {
  formatearFechaISO,
  opcionesTrimestre,
  trimestreActual,
} from "@/lib/eos";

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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="type-page-title">Rocks</h1>
          <p className="text-muted-foreground">
            Metas trimestrales con responsable, fecha límite y avance.
          </p>
        </div>
        {isAdmin && (
          <Button type="button" onClick={abrirNuevo}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo Rock
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <Select value={trimestre} onValueChange={setTrimestre}>
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Trimestre" />
            </SelectTrigger>
            <SelectContent>
              {opciones.map((opcion) => (
                <SelectItem key={opcion} value={opcion}>
                  {opcion}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Badge variant="outline">
            {rocks.length} {rocks.length === 1 ? "Rock" : "Rocks"} en {trimestre}
          </Badge>
        </div>
      </div>

      {rocks.length > 7 && (
        <Alert className="border-amber-500/60">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertTitle>Más de 7 Rocks en el trimestre</AlertTitle>
          <AlertDescription>
            Hay {rocks.length} Rocks en {trimestre}. Lo recomendable es priorizar entre 3 y 7
            Rocks por trimestre.
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Card className="border-destructive">
          <CardContent className="p-4 text-sm text-destructive">
            No se pudieron cargar los Rocks: {(error as Error).message}
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando Rocks...
          </CardContent>
        </Card>
      ) : rocks.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            No hay Rocks registrados en {trimestre}.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Marcar Rock como hecho</DialogTitle>
            <DialogDescription>{rockHecho?.titulo}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-md border p-3">
              <Checkbox
                id="rock-cumplido-fecha"
                checked={cumplidoEnFecha}
                onCheckedChange={(valor) => {
                  setCumplidoEnFecha(valor === true);
                  if (valor === true) {
                    setErrorMotivo("");
                  }
                }}
              />
              <div className="space-y-1">
                <label htmlFor="rock-cumplido-fecha" className="text-sm font-medium leading-none">
                  Se cumplió en la fecha comprometida
                </label>
                <p className="text-xs text-muted-foreground">
                  Si no se cumplió en la fecha, se pedirá el motivo.
                </p>
              </div>
            </div>

            {!cumplidoEnFecha && (
              <div className="space-y-2">
                <label htmlFor="rock-motivo-incumplimiento" className="text-sm font-medium">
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
                />
                {errorMotivo && <p className="text-sm text-destructive">{errorMotivo}</p>}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRockHecho(null)}
              disabled={marcarHechoMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => void confirmarMarcarHecho()}
              disabled={marcarHechoMutation.isPending}
            >
              {marcarHechoMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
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
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancelar Rock</DialogTitle>
            <DialogDescription>{rockCancelar?.titulo}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="rock-motivo-cancelacion" className="text-sm font-medium">
              Motivo de cancelación (opcional)
            </label>
            <Textarea
              id="rock-motivo-cancelacion"
              value={motivoCancelacion}
              onChange={(e) => setMotivoCancelacion(e.target.value)}
              rows={3}
              placeholder="Describe por qué se cancela este Rock"
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRockCancelar(null)}
              disabled={cancelarMutation.isPending}
            >
              Volver
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void confirmarCancelacion()}
              disabled={cancelarMutation.isPending}
            >
              {cancelarMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Cancelar Rock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

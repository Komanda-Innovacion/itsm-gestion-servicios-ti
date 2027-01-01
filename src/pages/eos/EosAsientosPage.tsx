import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Network, Pencil, Plus, RefreshCw, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AsientoDialog } from "@/components/eos/AsientoDialog";
import { PeopleAnalyzerSection } from "@/components/eos/PeopleAnalyzerSection";
import { EosTabs } from "@/components/eos/EosTabs";
import { eosAsientoService } from "@/services/eosAsientoService";
import { listarPerfilesEos } from "@/services/eosCommon";
import { construirArbolAsientos, type EosAsientoNodo } from "@/lib/eos";
import { cn } from "@/lib/utils";
import type { AsientoFormValues } from "@/schemas/eosSchema";
import type { EosAsiento, EosPerfil } from "@/types/eos";
import {
  GESTION_BADGE_NEUTRAL,
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_EMPTY,
  GESTION_SURFACE,
  GESTION_TABS_LIST,
  GESTION_TAB_TRIGGER,
} from "@/components/gestion/gestionStyles";

const EOS_ASIENTOS_QUERY_KEY = ["eos-asientos"] as const;

interface NodoAsientoProps {
  nodo: EosAsientoNodo;
  asientosPorId: Map<string, EosAsiento>;
  perfilesPorId: Map<string, EosPerfil>;
  puedeEditar: boolean;
  onEditar: (asiento: EosAsiento) => void;
  onEliminar: (asiento: EosAsiento) => void;
}

function NodoAsiento({
  nodo,
  asientosPorId,
  perfilesPorId,
  puedeEditar,
  onEditar,
  onEliminar,
}: NodoAsientoProps) {
  const persona = nodo.persona_id ? perfilesPorId.get(nodo.persona_id) : undefined;
  const padre = nodo.reporta_a ? asientosPorId.get(nodo.reporta_a) : undefined;

  return (
    <div className="space-y-1.5">
      <div
        className={cn(
          "rounded-xl border border-white/[0.06] bg-[#131722] p-3 transition-colors hover:border-white/[0.1]",
          !nodo.activo && "opacity-60",
        )}
      >
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-medium text-slate-100">{nodo.nombre_asiento}</h3>
              {persona ? (
                <Badge
                  variant="outline"
                  className="h-5 border-indigo-500/20 bg-indigo-500/10 px-2 text-[10px] font-medium text-indigo-300"
                >
                  {persona.full_name || persona.username}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className={cn("h-5 px-2 text-[10px] font-medium", GESTION_BADGE_NEUTRAL)}
                >
                  Vacante
                </Badge>
              )}
              {!nodo.activo && (
                <Badge
                  variant="outline"
                  className={cn("h-5 px-2 text-[10px] font-medium", GESTION_BADGE_NEUTRAL)}
                >
                  Inactivo
                </Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Reporta a: {padre ? padre.nombre_asiento : "Sin jefe (raíz)"}
            </p>
            {nodo.responsabilidad && (
              <p className="whitespace-pre-line text-xs text-slate-400">{nodo.responsabilidad}</p>
            )}
          </div>

          {puedeEditar && (
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onEditar(nodo)}
                aria-label={`Editar asiento ${nodo.nombre_asiento}`}
                className={cn(GESTION_BUTTON_GHOST, "h-7 w-7")}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(GESTION_BUTTON_GHOST, "h-7 w-7 hover:text-rose-400")}
                onClick={() => onEliminar(nodo)}
                aria-label={`Eliminar asiento ${nodo.nombre_asiento}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {nodo.hijos.length > 0 && (
        <div className="ml-4 space-y-1.5 border-l border-white/[0.08] pl-4 sm:ml-6 sm:pl-5">
          {nodo.hijos.map((hijo) => (
            <NodoAsiento
              key={hijo.id}
              nodo={hijo}
              asientosPorId={asientosPorId}
              perfilesPorId={perfilesPorId}
              puedeEditar={puedeEditar}
              onEditar={onEditar}
              onEliminar={onEliminar}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function EosAsientosPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [dialogAbierto, setDialogAbierto] = useState(false);
  const [asientoEditando, setAsientoEditando] = useState<EosAsiento | null>(null);
  const [asientoEliminar, setAsientoEliminar] = useState<EosAsiento | null>(null);

  const { data: perfiles = [] } = useQuery({
    queryKey: ["eos-perfiles"],
    queryFn: listarPerfilesEos,
  });

  const {
    data: asientos = [],
    isLoading,
    error,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: EOS_ASIENTOS_QUERY_KEY,
    queryFn: () => eosAsientoService.fetchAsientos(),
  });

  const arbol = useMemo(() => construirArbolAsientos(asientos), [asientos]);
  const asientosPorId = useMemo(
    () => new Map(asientos.map((asiento) => [asiento.id, asiento])),
    [asientos],
  );
  const perfilesPorId = useMemo(
    () => new Map(perfiles.map((perfil) => [perfil.id, perfil])),
    [perfiles],
  );

  const guardarMutation = useMutation({
    mutationFn: async (variables: { id?: string; valores: AsientoFormValues }) => {
      if (variables.id) {
        await eosAsientoService.actualizarAsiento(variables.id, variables.valores);
        return;
      }
      await eosAsientoService.crearAsiento(variables.valores);
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: EOS_ASIENTOS_QUERY_KEY });
      toast.success(variables.id ? "Asiento actualizado" : "Asiento creado");
      setDialogAbierto(false);
      setAsientoEditando(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo guardar el asiento: ${err.message}`);
    },
  });

  const eliminarMutation = useMutation({
    mutationFn: (id: string) => eosAsientoService.eliminarAsiento(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EOS_ASIENTOS_QUERY_KEY });
      toast.success("Asiento eliminado");
      setAsientoEliminar(null);
    },
    onError: (err: Error) => {
      toast.error(`No se pudo eliminar el asiento: ${err.message}`);
    },
  });

  const abrirNuevo = () => {
    setAsientoEditando(null);
    setDialogAbierto(true);
  };

  const abrirEditar = (asiento: EosAsiento) => {
    setAsientoEditando(asiento);
    setDialogAbierto(true);
  };

  return (
    <div className={GESTION_SURFACE}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-50">Asientos</h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Accountability Chart: asientos, responsables y jerarquía de reporte.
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
              <Plus className="h-3.5 w-3.5" /> Nuevo asiento
            </Button>
          )}
        </div>
      </div>

      <EosTabs />

      {error && (
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          No se pudieron cargar los asientos: {(error as Error).message}
        </div>
      )}

      <Tabs defaultValue="chart" className="space-y-3">
        <TabsList className={GESTION_TABS_LIST}>
          <TabsTrigger value="chart" className={GESTION_TAB_TRIGGER}>
            <Network className="h-3.5 w-3.5" />
            Accountability Chart
          </TabsTrigger>
          <TabsTrigger value="people" className={GESTION_TAB_TRIGGER}>
            <Users className="h-3.5 w-3.5" />
            People Analyzer
          </TabsTrigger>
        </TabsList>

        <TabsContent value="chart" className="mt-0">
          {isLoading ? (
            <div className={cn(GESTION_CARD, "flex items-center gap-2 p-6 text-xs text-slate-400")}>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Cargando asientos...
            </div>
          ) : asientos.length === 0 ? (
            <div className={GESTION_EMPTY}>
              <Network className="h-7 w-7 text-slate-500" />
              <p className="text-sm font-medium text-slate-200">
                Aún no hay asientos registrados
              </p>
              <p className="text-xs text-slate-400">
                {isAdmin
                  ? "Crea el primero con «Nuevo asiento»."
                  : "El Accountability Chart se mostrará aquí."}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {arbol.map((nodo) => (
                <NodoAsiento
                  key={nodo.id}
                  nodo={nodo}
                  asientosPorId={asientosPorId}
                  perfilesPorId={perfilesPorId}
                  puedeEditar={isAdmin}
                  onEditar={abrirEditar}
                  onEliminar={setAsientoEliminar}
                />
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="people" className="mt-0">
          <PeopleAnalyzerSection perfiles={perfiles} asientos={asientos} puedeEditar={isAdmin} />
        </TabsContent>
      </Tabs>

      {dialogAbierto && (
        <AsientoDialog
          open={dialogAbierto}
          onOpenChange={(abierto) => {
            setDialogAbierto(abierto);
            if (!abierto) setAsientoEditando(null);
          }}
          asiento={asientoEditando}
          asientos={asientos}
          perfiles={perfiles}
          guardando={guardarMutation.isPending}
          onSubmit={async (valores) => {
            await guardarMutation.mutateAsync({
              id: asientoEditando?.id,
              valores,
            });
          }}
        />
      )}

      <AlertDialog
        open={Boolean(asientoEliminar)}
        onOpenChange={(abierto) => {
          if (!abierto) setAsientoEliminar(null);
        }}
      >
        <AlertDialogContent className="border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-100">Eliminar asiento</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              Se eliminará el asiento «{asientoEliminar?.nombre_asiento}». Los asientos que
              reportan a este quedarán sin jefe (raíz). Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={eliminarMutation.isPending}
              className={cn(GESTION_BUTTON_OUTLINE, "sm:mt-0")}
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              className="gap-1.5 bg-rose-600 text-white hover:bg-rose-500"
              disabled={eliminarMutation.isPending}
              onClick={(evento) => {
                evento.preventDefault();
                if (asientoEliminar) eliminarMutation.mutate(asientoEliminar.id);
              }}
            >
              {eliminarMutation.isPending && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

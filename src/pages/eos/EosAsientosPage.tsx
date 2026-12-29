import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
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
import { Card, CardContent } from "@/components/ui/card";
import { AsientoDialog } from "@/components/eos/AsientoDialog";
import { PeopleAnalyzerSection } from "@/components/eos/PeopleAnalyzerSection";
import { eosAsientoService } from "@/services/eosAsientoService";
import { listarPerfilesEos } from "@/services/eosCommon";
import { construirArbolAsientos, type EosAsientoNodo } from "@/lib/eos";
import { cn } from "@/lib/utils";
import type { AsientoFormValues } from "@/schemas/eosSchema";
import type { EosAsiento, EosPerfil } from "@/types/eos";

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
    <div className="space-y-2">
      <div
        className={cn(
          "rounded-lg border bg-card p-3 shadow-sm",
          !nodo.activo && "opacity-60",
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{nodo.nombre_asiento}</h3>
              {persona ? (
                <Badge variant="secondary">{persona.full_name || persona.username}</Badge>
              ) : (
                <Badge variant="outline">Vacante</Badge>
              )}
              {!nodo.activo && <Badge variant="outline">Inactivo</Badge>}
            </div>
            <p className="text-sm text-muted-foreground">
              Reporta a: {padre ? padre.nombre_asiento : "Sin jefe (raíz)"}
            </p>
            {nodo.responsabilidad && (
              <p className="text-sm whitespace-pre-line">{nodo.responsabilidad}</p>
            )}
          </div>

          {puedeEditar && (
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => onEditar(nodo)}
                aria-label={`Editar asiento ${nodo.nombre_asiento}`}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-destructive hover:text-destructive"
                onClick={() => onEliminar(nodo)}
                aria-label={`Eliminar asiento ${nodo.nombre_asiento}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>

      {nodo.hijos.length > 0 && (
        <div className="ml-4 space-y-2 border-l pl-4 sm:ml-6 sm:pl-6">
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="type-page-title">Asientos</h1>
          <p className="text-muted-foreground">
            Accountability Chart: asientos, responsables y jerarquía de reporte.
          </p>
        </div>
        {isAdmin && (
          <Button type="button" onClick={abrirNuevo}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo asiento
          </Button>
        )}
      </div>

      {error && (
        <Card className="border-destructive">
          <CardContent className="p-4 text-sm text-destructive">
            No se pudieron cargar los asientos: {(error as Error).message}
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <Card>
          <CardContent className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando asientos...
          </CardContent>
        </Card>
      ) : asientos.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Aún no hay asientos registrados en el Accountability Chart.
            {isAdmin ? " Crea el primero con «Nuevo asiento»." : ""}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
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
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Eliminar asiento</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el asiento «{asientoEliminar?.nombre_asiento}». Los asientos que
              reportan a este quedarán sin jefe (raíz). Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={eliminarMutation.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={eliminarMutation.isPending}
              onClick={(evento) => {
                evento.preventDefault();
                if (asientoEliminar) eliminarMutation.mutate(asientoEliminar.id);
              }}
            >
              {eliminarMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <PeopleAnalyzerSection perfiles={perfiles} asientos={asientos} puedeEditar={isAdmin} />
    </div>
  );
}

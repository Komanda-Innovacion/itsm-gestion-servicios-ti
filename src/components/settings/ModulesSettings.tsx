import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Lock, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/contexts/AuthContext";
import {
  construirMapaHabilitados,
  MODULOS,
  obtenerDefinicion,
  type ClaveModulo,
  type DefinicionModulo,
} from "@/config/modules";
import { MODULE_SETTINGS_QUERY_KEY } from "@/hooks/useModules";
import { moduleSettingsService } from "@/services/moduleSettingsService";
import { auditLog } from "@/utils/auditHelper";

/**
 * Configuración → Módulos. Solo visible para admin/owner (pestaña gateada
 * en Settings.tsx y escritura protegida por RLS con public.is_admin()).
 * Deshabilitar un módulo pide confirmación: oculta su menú y bloquea sus
 * rutas para todos los usuarios hasta reactivarlo aquí.
 */
export function ModulesSettings() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [busqueda, setBusqueda] = useState("");
  const [pendienteDeshabilitar, setPendienteDeshabilitar] =
    useState<DefinicionModulo | null>(null);

  const { data: filas, isLoading, isError, refetch } = useQuery({
    queryKey: MODULE_SETTINGS_QUERY_KEY,
    queryFn: () => moduleSettingsService.obtener(),
  });

  const mapa = useMemo(
    () => (filas ? construirMapaHabilitados(filas) : null),
    [filas],
  );

  const alternar = useMutation({
    mutationFn: async ({ clave, habilitado }: { clave: ClaveModulo; habilitado: boolean }) =>
      moduleSettingsService.alternar(clave, habilitado, user?.id ?? null),
    onSuccess: (_data, variables) => {
      const definicion = obtenerDefinicion(variables.clave);
      void queryClient.invalidateQueries({ queryKey: MODULE_SETTINGS_QUERY_KEY });
      if (variables.habilitado) {
        toast.success(`Módulo ${definicion?.nombre} habilitado.`);
      } else {
        toast.success(`Módulo ${definicion?.nombre} deshabilitado para todos los usuarios.`);
      }
      void auditLog.update(
        "configuration",
        "module_settings",
        variables.clave,
        { habilitado: !variables.habilitado },
        { habilitado: variables.habilitado },
        `Módulo ${variables.habilitado ? "habilitado" : "deshabilitado"} desde Configuración: ${definicion?.nombre}`,
      );
    },
    onError: () => {
      toast.error(
        "No se pudo guardar el cambio. Verifica tus permisos de administrador e inténtalo de nuevo.",
      );
    },
  });

  const solicitarCambio = (definicion: DefinicionModulo, habilitado: boolean) => {
    if (definicion.esNucleo) return;
    if (!habilitado) {
      setPendienteDeshabilitar(definicion);
      return;
    }
    alternar.mutate({ clave: definicion.clave, habilitado });
  };

  const visibles = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    if (!termino) return MODULOS;
    return MODULOS.filter(
      (modulo) =>
        modulo.nombre.toLowerCase().includes(termino) ||
        modulo.descripcion.toLowerCase().includes(termino),
    );
  }, [busqueda]);

  const configurables = MODULOS.filter((modulo) => !modulo.esNucleo);
  const habilitadosCount = configurables.filter(
    (modulo) => mapa?.[modulo.clave] !== false,
  ).length;

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 p-6 text-muted-foreground">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Cargando módulos…
        </CardContent>
      </Card>
    );
  }

  if (isError || !filas || !mapa) {
    return (
      <Card>
        <CardContent className="space-y-3 p-6">
          <p className="text-sm text-destructive">
            No se pudo leer la configuración de módulos. Si acabas de desplegar esta
            función, es probable que la migración{" "}
            <code className="font-mono">20261211000000_module_settings</code> aún no esté
            aplicada en la base de datos.
          </p>
          <Button variant="outline" size="sm" className="gap-2" onClick={() => void refetch()}>
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <CardTitle>Módulos del sistema</CardTitle>
              <CardDescription>
                Habilita o deshabilita cada módulo según tu necesidad. Un módulo
                deshabilitado desaparece del menú lateral y bloquea sus rutas para
                todos los usuarios, incluidos administradores. El panel principal y
                esta misma configuración no se pueden deshabilitar.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="tabular-nums">
              {habilitadosCount} de {configurables.length} habilitados
            </Badge>
          </div>
          <div className="relative w-full max-w-sm pt-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar módulo…"
              className="pl-9"
              aria-label="Buscar módulo"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {visibles.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Sin resultados para “{busqueda}”.
            </p>
          )}
          {visibles.map((modulo) => {
            const Icono = modulo.icono;
            const habilitado = modulo.esNucleo ? true : mapa[modulo.clave] !== false;
            const guardando =
              alternar.isPending && alternar.variables?.clave === modulo.clave;
            return (
              <div
                key={modulo.clave}
                className="flex items-center gap-4 rounded-lg border p-4"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10">
                  <Icono className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{modulo.nombre}</p>
                    {modulo.esNucleo ? (
                      <Badge variant="outline" className="gap-1">
                        <Lock className="h-3 w-3" />
                        Núcleo
                      </Badge>
                    ) : (
                      <Badge variant={habilitado ? "default" : "secondary"}>
                        {habilitado ? "Habilitado" : "Deshabilitado"}
                      </Badge>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{modulo.descripcion}</p>
                </div>
                <Switch
                  checked={habilitado}
                  disabled={modulo.esNucleo || guardando}
                  onCheckedChange={(valor) => solicitarCambio(modulo, valor)}
                  aria-label={`Habilitar o deshabilitar ${modulo.nombre}`}
                />
              </div>
            );
          })}
        </CardContent>
      </Card>

      <AlertDialog
        open={pendienteDeshabilitar !== null}
        onOpenChange={(abierto) => {
          if (!abierto) setPendienteDeshabilitar(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              ¿Deshabilitar {pendienteDeshabilitar?.nombre}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              El módulo desaparecerá del menú lateral y sus rutas quedarán bloqueadas
              para todos los usuarios, incluidos administradores. Puedes rehabilitarlo
              cuando quieras desde esta misma pantalla; los datos no se eliminan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendienteDeshabilitar) {
                  alternar.mutate({
                    clave: pendienteDeshabilitar.clave,
                    habilitado: false,
                  });
                }
                setPendienteDeshabilitar(null);
              }}
            >
              Sí, deshabilitar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default ModulesSettings;

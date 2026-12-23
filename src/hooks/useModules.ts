import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { moduleSettingsService } from "@/services/moduleSettingsService";
import {
  construirMapaHabilitados,
  estaHabilitado,
  type ClaveModulo,
} from "@/config/modules";

export const MODULE_SETTINGS_QUERY_KEY = ["module-settings"] as const;

/**
 * Estado global de módulos (tabla `module_settings`).
 *
 * Mientras carga o si la lectura falla, `mapa` es null y todo se considera
 * habilitado (fail-open): la app nunca se bloquea por no poder leer la
 * configuración, p. ej. antes de aplicar la migración.
 */
export function useModules() {
  const { data: filas, isLoading, isError, refetch } = useQuery({
    queryKey: MODULE_SETTINGS_QUERY_KEY,
    queryFn: () => moduleSettingsService.obtener(),
    staleTime: 60 * 1000,
    retry: 1,
  });

  const mapa = useMemo(
    () => (filas && !isError ? construirMapaHabilitados(filas) : null),
    [filas, isError],
  );

  const verificar = useCallback(
    (clave: ClaveModulo) => estaHabilitado(clave, mapa),
    [mapa],
  );

  return {
    mapa,
    cargando: isLoading,
    error: isError,
    estaHabilitado: verificar,
    refetch,
  };
}

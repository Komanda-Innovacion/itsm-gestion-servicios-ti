/**
 * Hooks de React Query para el dashboard de monitoreo de latencia.
 *
 * Sólo el rol `owner` puede leer estos datos: la política RLS de la tabla
 * `slow_requests` rechaza cualquier otra sesión.
 */

import { useQuery } from "@tanstack/react-query";
import {
  listarPeticionesLentas,
  obtenerEstadisticasLatencia,
  type EstadisticasLatencia,
  type FilaPeticionLenta,
  type FiltrosPeticionesLentas,
} from "@/services/slowRequestService";

/** Rango temporal disponible en el dashboard. */
export type RangoLatencia = "1h" | "24h" | "7d" | "30d";

export const RANGOS_LATENCIA: { valor: RangoLatencia; etiqueta: string; horas: number }[] = [
  { valor: "1h", etiqueta: "Última hora", horas: 1 },
  { valor: "24h", etiqueta: "Últimas 24 h", horas: 24 },
  { valor: "7d", etiqueta: "Últimos 7 días", horas: 24 * 7 },
  { valor: "30d", etiqueta: "Últimos 30 días", horas: 24 * 30 },
];

/** Calcula la fecha inicial del rango seleccionado. */
export function calcularDesde(rango: RangoLatencia): string {
  const horas = RANGOS_LATENCIA.find((r) => r.valor === rango)?.horas ?? 24;
  return new Date(Date.now() - horas * 60 * 60 * 1000).toISOString();
}

export function useEstadisticasLatencia(
  rango: RangoLatencia,
  origen: FiltrosPeticionesLentas["origen"],
) {
  const desde = calcularDesde(rango);

  return useQuery({
    queryKey: ["monitoreo", "latencia", "estadisticas", rango, origen ?? "todos"],
    queryFn: () => obtenerEstadisticasLatencia({ desde, origen }),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function usePeticionesLentas(
  rango: RangoLatencia,
  origen: FiltrosPeticionesLentas["origen"],
  limite = 50,
) {
  const desde = calcularDesde(rango);

  return useQuery({
    queryKey: ["monitoreo", "latencia", "peticiones", rango, origen ?? "todos", limite],
    queryFn: () => listarPeticionesLentas({ desde, origen, limite }),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export type { EstadisticasLatencia, FilaPeticionLenta };

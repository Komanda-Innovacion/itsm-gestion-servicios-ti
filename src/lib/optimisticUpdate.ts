import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Instantánea de los datos de las consultas afectadas por una mutación.
 * Se usa para revertir (rollback) los cambios optimistas si la operación falla.
 */
export interface OptimisticSnapshot {
  queryKey: QueryKey;
  data: unknown;
}

/** Forma de una respuesta paginada normalizada por `buildPaginatedResult`. */
export interface PaginatedShape<T> {
  data: T[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

const isPaginated = <T,>(value: unknown): value is PaginatedShape<T> =>
  !!value && typeof value === "object" && Array.isArray((value as { data?: unknown }).data);

const containsItem = <T extends { id: string }>(raw: unknown, id: string): boolean => {
  if (Array.isArray(raw)) return raw.some((item) => (item as T).id === id);
  if (isPaginated<T>(raw)) return raw.data.some((item) => item.id === id);
  return false;
};

const recalcTotalPages = <T,>(page: PaginatedShape<T>, totalCount: number): number =>
  page.pageSize > 0 ? Math.ceil(totalCount / page.pageSize) : page.totalPages;

/**
 * Captura el estado actual de todas las consultas que coinciden con la clave.
 * La clave funciona como prefijo, por lo que `["assets"]` también captura
 * `["assets", filtros, búsqueda, página, tamaño]`.
 */
export const snapshotQueries = (
  queryClient: QueryClient,
  queryKey: QueryKey,
): OptimisticSnapshot[] =>
  queryClient
    .getQueriesData({ queryKey })
    .map(([key, data]) => ({ queryKey: key, data }));

/** Restaura el estado capturado previamente (rollback tras un error). */
export const restoreQueries = (
  queryClient: QueryClient,
  snapshot: OptimisticSnapshot[],
): void => {
  snapshot.forEach(({ queryKey, data }) => {
    queryClient.setQueryData(queryKey, data);
  });
};

/**
 * Aplica un cambio optimista a todas las consultas que coinciden con la clave.
 * Soporta listas planas (`T[]`) y respuestas paginadas (`PaginatedResult<T>`).
 */
export const updateListQueries = <T,>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  updater: (items: T[]) => T[],
): void => {
  queryClient.setQueriesData({ queryKey }, (raw) => {
    if (Array.isArray(raw)) return updater(raw as T[]);
    if (isPaginated<T>(raw)) {
      const next = updater(raw.data);
      const delta = next.length - raw.data.length;
      if (delta === 0) return { ...raw, data: next };
      const totalCount = Math.max(0, raw.totalCount + delta);
      return {
        ...raw,
        data: next,
        totalCount,
        totalPages: recalcTotalPages(raw, totalCount),
      };
    }
    return raw;
  });
};

/**
 * Actualiza una consulta de objeto único (detalle) aplicando un parche
 * inmediato, sin esperar la respuesta del servidor.
 */
export const updateItemQuery = <T extends object>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  patch: Partial<T>,
): void => {
  queryClient.setQueryData<T>(queryKey, (old) => (old ? { ...old, ...patch } : old));
};

/** Actualiza un registro por id dentro de todas las listas cacheadas de la clave. */
export const updateListItem = <T extends { id: string }>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  id: string,
  patch: Partial<T>,
): void => {
  updateListQueries<T>(queryClient, queryKey, (items) =>
    items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  );
};

/** Elimina un registro por id de todas las listas cacheadas de la clave. */
export const removeListItem = <T extends { id: string }>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  id: string,
): void => {
  const present = queryClient
    .getQueriesData({ queryKey })
    .some(([, raw]) => containsItem<T>(raw, id));

  queryClient.setQueriesData({ queryKey }, (raw) => {
    if (Array.isArray(raw)) return (raw as T[]).filter((item) => item.id !== id);
    if (isPaginated<T>(raw)) {
      const data = raw.data.filter((item) => item.id !== id);
      if (!present) return { ...raw, data };
      const totalCount = Math.max(0, raw.totalCount - 1);
      return {
        ...raw,
        data,
        totalCount,
        totalPages: recalcTotalPages(raw, totalCount),
      };
    }
    return raw;
  });
};

/**
 * Inserta un registro al inicio de la lista. En respuestas paginadas el
 * elemento solo se inserta en la primera página, pero el total se actualiza
 * de forma inmediata para que los contadores no se retrasen.
 */
export const prependListItem = <T extends { id: string }>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  item: T,
): void => {
  queryClient.setQueriesData({ queryKey }, (raw) => {
    if (Array.isArray(raw)) return [item, ...(raw as T[])];
    if (isPaginated<T>(raw)) {
      const totalCount = raw.totalCount + 1;
      const data = raw.currentPage <= 1 ? [item, ...raw.data] : raw.data;
      return {
        ...raw,
        data,
        totalCount,
        totalPages: recalcTotalPages(raw, totalCount),
      };
    }
    return raw;
  });
};

/**
 * Prepara una mutación optimista: cancela las peticiones en curso para evitar
 * que una respuesta antigua pise el cambio optimista y captura el estado para
 * poder revertirlo si la operación falla.
 */
export const prepareOptimistic = async (
  queryClient: QueryClient,
  queryKey: QueryKey,
): Promise<OptimisticSnapshot[]> => {
  await queryClient.cancelQueries({ queryKey });
  return snapshotQueries(queryClient, queryKey);
};

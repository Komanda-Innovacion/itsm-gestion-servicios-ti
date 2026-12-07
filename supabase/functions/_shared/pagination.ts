/**
 * Clave de cooperación (shared contract) para paginación desde Edge Functions.
 *
 * El frontend y los Edge Functions comparten esta firma obligatoria:
 *   { data: T[], totalCount: number, currentPage: number, pageSize: number, totalPages: number }
 *
 * Se define `paginate()` para extraer parámetros de la query string (sin validar
 * EstadoSuscripcion u otros campos específicos) y `paginatedResponseShape` para
 * reagregar el cuerpoResponse a la firma canónica. Ambos usan un límite máximo
 * seguro (`MAX_PAGE_SIZE`) para evitar queries de 100k filas.
 */
export const MAX_PAGE_SIZE = 100;

export function normalizePagination(input?: {
  page?: number;
  pageSize?: number;
}): {
  page: number;
  pageSize: number;
  from: number;
  to: number;
} {
  const page = Math.max(1, Math.floor((Number(input?.page) || 1) + 0));
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Math.floor((Number(input?.pageSize) || 20) + 0)),
  );
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  return { page, pageSize, from, to };
}

/**
 * Lee `page` / `pageSize` de la query string (seguro: Number(+0)) y retorna un
 * cursor al slice correspondiente, respetando MAX_PAGE_SIZE.
 */
export function buildRangeFromQueryParams(searchParams: URLSearchParams): {
  page: number;
  pageSize: number;
  from: number;
  to: number;
} {
  return normalizePagination({
    page: Number(searchParams.get("page")) || undefined,
    pageSize: Number(searchParams.get("pageSize")) || undefined,
  });
}

/**
 * Reagrega los datos de una query de Supabase a la firma canónica de
 * paginación. `data` es la array traído por la consulta.
 */
export function paginatedResponseShape<T extends Record<string, unknown>>(
  data: T[],
  count: number,
  page: number,
  pageSize: number,
): {
  data: T[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  totalPages: number;
} {
  return {
    data,
    totalCount: count ?? 0,
    currentPage: page,
    pageSize,
    totalPages: count > 0 ? Math.ceil(count / pageSize) : 0,
  };
}

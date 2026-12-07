import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  type PaginatedResult,
  type PaginationParams,
} from "@/types/pagination";

/** Normaliza los parámetros de paginación recibidos desde la UI o desde una Edge Function. */
export function normalizePagination(params: PaginationParams = {}): {
  page: number;
  pageSize: number;
  from: number;
  to: number;
} {
  const rawPage = Number(params.page ?? 1);
  const rawPageSize = Number(params.pageSize ?? DEFAULT_PAGE_SIZE);

  const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
  const pageSize = Number.isFinite(rawPageSize)
    ? Math.min(MAX_PAGE_SIZE, Math.max(1, Math.floor(rawPageSize)))
    : DEFAULT_PAGE_SIZE;

  const from = (page - 1) * pageSize;

  return { page, pageSize, from, to: from + pageSize - 1 };
}

/** Construye la respuesta paginada estándar para servicios y Edge Functions. */
export function buildPaginatedResult<T>(
  data: T[],
  totalCount: number,
  page: number,
  pageSize: number,
): PaginatedResult<T> {
  return {
    data,
    totalCount,
    totalPages: Math.ceil(totalCount / pageSize),
    currentPage: page,
    pageSize,
  };
}

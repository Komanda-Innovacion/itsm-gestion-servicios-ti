import { useCallback, useEffect, useState } from "react";
import { DEFAULT_PAGE_SIZE, PAGE_SIZE_OPTIONS } from "@/types/pagination";

function readStoredPageSize(storageKey?: string, fallback = DEFAULT_PAGE_SIZE): number {
  if (!storageKey) return fallback;
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) return fallback;
    const parsed = Number.parseInt(stored, 10);
    if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(parsed)) return parsed;
  } catch {
    // localStorage puede no estar disponible
  }
  return fallback;
}

interface UsePaginationStateOptions {
  storageKey?: string;
  initialPageSize?: number;
}

/**
 * Estado de paginación con persistencia opcional del tamaño de página.
 * Al cambiar el tamaño o los filtros, vuelve a la primera página.
 */
export function usePaginationState(options: UsePaginationStateOptions = {}) {
  const { storageKey, initialPageSize = DEFAULT_PAGE_SIZE } = options;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(() => readStoredPageSize(storageKey, initialPageSize));

  useEffect(() => {
    if (!storageKey) return;
    try {
      localStorage.setItem(storageKey, String(pageSize));
    } catch {
      // localStorage puede no estar disponible
    }
  }, [pageSize, storageKey]);

  const handlePageSizeChange = useCallback((size: number) => {
    setPageSize(size);
    setPage(1);
  }, []);

  const resetPage = useCallback(() => setPage(1), []);

  return {
    page,
    pageSize,
    setPage,
    setPageSize: handlePageSizeChange,
    resetPage,
  };
}

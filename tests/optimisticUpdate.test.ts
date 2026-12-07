/**
 * Tests unitarios para las utilidades de actualización optimista (Optimistic UI)
 */
import { describe, it, expect, beforeEach } from "vite-plus/test";
import { QueryClient } from "@tanstack/react-query";
import {
  prependListItem,
  removeListItem,
  restoreQueries,
  snapshotQueries,
  updateItemQuery,
  updateListItem,
} from "@/lib/optimisticUpdate";

interface Item {
  id: string;
  name: string;
  status?: string;
}

interface PaginatedItems {
  data: Item[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

const KEY = ["assets"];

describe("optimisticUpdate", () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
  });

  it("actualiza un elemento dentro de una lista simple", () => {
    queryClient.setQueryData<Item[]>(KEY, [
      { id: "1", name: "Laptop" },
      { id: "2", name: "Monitor" },
    ]);

    updateListItem<Item>(queryClient, KEY, "1", { status: "Activo" });

    const cache = queryClient.getQueryData<Item[]>(KEY);
    expect(cache?.[0]).toMatchObject({ id: "1", status: "Activo" });
    expect(cache?.[1]).toMatchObject({ id: "2", name: "Monitor" });
  });

  it("actualiza un elemento dentro de una respuesta paginada sin alterar el total", () => {
    const paginated: PaginatedItems = {
      data: [
        { id: "1", name: "Laptop" },
        { id: "2", name: "Monitor" },
      ],
      totalCount: 42,
      totalPages: 3,
      currentPage: 1,
      pageSize: 20,
    };
    queryClient.setQueryData<PaginatedItems>(KEY, paginated);

    updateListItem<Item>(queryClient, KEY, "2", { status: "Inactivo" });

    const cache = queryClient.getQueryData<PaginatedItems>(KEY);
    expect(cache?.data[1].status).toBe("Inactivo");
    expect(cache?.totalCount).toBe(42);
    expect(cache?.totalPages).toBe(3);
  });

  it("elimina un elemento y descuenta el total de la respuesta paginada", () => {
    const paginated: PaginatedItems = {
      data: [
        { id: "1", name: "Laptop" },
        { id: "2", name: "Monitor" },
      ],
      totalCount: 2,
      totalPages: 1,
      currentPage: 1,
      pageSize: 20,
    };
    queryClient.setQueryData<PaginatedItems>(KEY, paginated);

    removeListItem<Item>(queryClient, KEY, "1");

    const cache = queryClient.getQueryData<PaginatedItems>(KEY);
    expect(cache?.data).toHaveLength(1);
    expect(cache?.data[0].id).toBe("2");
    expect(cache?.totalCount).toBe(1);
    expect(cache?.totalPages).toBe(1);
  });

  it("inserta al inicio y actualiza el total de forma inmediata", () => {
    const paginated: PaginatedItems = {
      data: [{ id: "1", name: "Laptop" }],
      totalCount: 1,
      totalPages: 1,
      currentPage: 1,
      pageSize: 20,
    };
    queryClient.setQueryData<PaginatedItems>(KEY, paginated);

    prependListItem<Item>(queryClient, KEY, { id: "temp", name: "Nuevo" });

    const cache = queryClient.getQueryData<PaginatedItems>(KEY);
    expect(cache?.data[0].id).toBe("temp");
    expect(cache?.totalCount).toBe(2);
    expect(cache?.totalPages).toBe(1);
  });

  it("no inserta el elemento en páginas distintas de la primera", () => {
    const paginated: PaginatedItems = {
      data: [{ id: "9", name: "Página 3" }],
      totalCount: 42,
      totalPages: 3,
      currentPage: 3,
      pageSize: 20,
    };
    queryClient.setQueryData<PaginatedItems>(KEY, paginated);

    prependListItem<Item>(queryClient, KEY, { id: "temp", name: "Nuevo" });

    const cache = queryClient.getQueryData<PaginatedItems>(KEY);
    expect(cache?.data).toHaveLength(1);
    expect(cache?.data[0].id).toBe("9");
    expect(cache?.totalCount).toBe(43);
  });

  it("restaura el estado previo (rollback) tras una instantánea", () => {
    queryClient.setQueryData<Item[]>(KEY, [{ id: "1", name: "Laptop" }]);

    const snapshot = snapshotQueries(queryClient, KEY);
    updateListItem<Item>(queryClient, KEY, "1", { name: "Cambiado" });
    removeListItem<Item>(queryClient, KEY, "1");

    expect(queryClient.getQueryData<Item[]>(KEY)).toHaveLength(0);

    restoreQueries(queryClient, snapshot);

    const cache = queryClient.getQueryData<Item[]>(KEY);
    expect(cache).toHaveLength(1);
    expect(cache?.[0].name).toBe("Laptop");
  });

  it("aplica un parche sobre una consulta de objeto único", () => {
    queryClient.setQueryData<Item>(["ticket", "abc"], { id: "abc", name: "Ticket" });

    updateItemQuery<Item>(queryClient, ["ticket", "abc"], { status: "cerrado" });

    const cache = queryClient.getQueryData<Item>(["ticket", "abc"]);
    expect(cache).toMatchObject({ id: "abc", name: "Ticket", status: "cerrado" });
  });
});

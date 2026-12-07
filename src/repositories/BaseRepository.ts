import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { Tables, TablesInsert, TablesUpdate } from "@/types/database";

export class RepositoryError extends Error {
  constructor(
    message: string,
    public code?: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type QueryBuilder = ReturnType<typeof supabase.from>;

export abstract class BaseRepository<
  TTable extends keyof import("@/types/database").DatabaseTables,
  TRow = Tables<TTable>,
  TInsert = TablesInsert<TTable>,
  TUpdate = TablesUpdate<TTable>,
> {
  protected constructor(protected readonly tableName: TTable) {}

  protected handleError(error: unknown, operation: string): never {
    console.error(`[${this.tableName}] ${operation} failed:`, error);
    throw new RepositoryError(
      error instanceof Error ? error.message : `Failed to ${operation}`,
      error instanceof Error && "code" in error ? (error as any).code : undefined,
      error,
    );
  }

  protected handleResult<TData>(data: TData | null, error: unknown, operation: string): TData {
    if (error) {
      this.handleError(error, operation);
    }
    if (!data) {
      throw new RepositoryError(`No data returned from ${operation}`, "NOT_FOUND");
    }
    return data;
  }

  async findById(id: string): Promise<TRow> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select("*")
        .eq("id" as any, id)
        .single();

      return this.handleResult(data as TRow, error, "findById");
    } catch (error) {
      this.handleError(error, "findById");
    }
  }

  async findAll(): Promise<TRow[]> {
    try {
      const { data, error } = await supabase.from(this.tableName).select("*");

      if (error) throw error;
      return (data as TRow[]) || [];
    } catch (error) {
      this.handleError(error, "findAll");
    }
  }

  async create(data: TInsert): Promise<TRow> {
    try {
      const { data: result, error } = await supabase
        .from(this.tableName)
        .insert(data as any)
        .select()
        .single();

      return this.handleResult(result as TRow, error, "create");
    } catch (error) {
      this.handleError(error, "create");
    }
  }

  async update(id: string, data: TUpdate): Promise<TRow> {
    try {
      const { data: result, error } = await supabase
        .from(this.tableName)
        .update({ ...data, updated_at: nowUTC() } as any)
        .eq("id" as any, id)
        .select()
        .single();

      return this.handleResult(result as TRow, error, "update");
    } catch (error) {
      this.handleError(error, "update");
    }
  }

  async delete(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from(this.tableName)
        .delete()
        .eq("id" as any, id);

      if (error) throw error;
    } catch (error) {
      this.handleError(error, "delete");
    }
  }

  async findByField<K extends keyof TRow>(field: K, value: TRow[K]): Promise<TRow | null> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select("*")
        .eq(field as any, value as any)
        .single();

      if (error && error.code !== "PGRST116") throw error;
      return (data as TRow) || null;
    } catch (error) {
      if (error && (error as any).code === "PGRST116") {
        return null;
      }
      this.handleError(error, `findByField(${String(field)})`);
    }
  }

  async findManyByField<K extends keyof TRow>(field: K, value: TRow[K]): Promise<TRow[]> {
    try {
      const { data, error } = await supabase
        .from(this.tableName)
        .select("*")
        .eq(field as any, value as any);

      if (error) throw error;
      return (data as TRow[]) || [];
    } catch (error) {
      this.handleError(error, `findManyByField(${String(field)})`);
    }
  }

  async count(conditions?: Record<string, unknown>): Promise<number> {
    try {
      let query = supabase.from(this.tableName).select("*", { count: "exact", head: true });

      if (conditions) {
        Object.entries(conditions).forEach(([key, value]) => {
          query = query.eq(key as any, value as any);
        });
      }

      const { count, error } = await query;
      if (error) throw error;
      return count || 0;
    } catch (error) {
      this.handleError(error, "count");
    }
  }

  async paginate(
    page: number = 1,
    pageSize: number = 20,
    conditions?: Record<string, unknown>,
    orderBy?: { field: string; ascending?: boolean },
  ): Promise<PaginatedResult<TRow>> {
    try {
      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;

      let countQuery = supabase.from(this.tableName).select("*", { count: "exact", head: true });

      let dataQuery = supabase.from(this.tableName).select("*");

      if (conditions) {
        Object.entries(conditions).forEach(([key, value]) => {
          countQuery = countQuery.eq(key as any, value as any);
          dataQuery = dataQuery.eq(key as any, value as any);
        });
      }

      if (orderBy) {
        dataQuery = dataQuery.order(orderBy.field as any, {
          ascending: orderBy.ascending ?? false,
        });
      }

      const { count, error: countError } = await countQuery;
      if (countError) throw countError;

      const { data, error } = await dataQuery.range(from, to);
      if (error) throw error;

      const totalCount = count || 0;
      return {
        data: (data as TRow[]) || [],
        totalCount,
        page,
        pageSize,
        totalPages: Math.ceil(totalCount / pageSize),
      };
    } catch (error) {
      this.handleError(error, "paginate");
    }
  }

  async upsert(data: TInsert, onConflict: string = "id"): Promise<TRow> {
    try {
      const { data: result, error } = await supabase
        .from(this.tableName)
        .upsert(data as any, { onConflict, ignoreDuplicates: false })
        .select()
        .single();

      return this.handleResult(result as TRow, error, "upsert");
    } catch (error) {
      this.handleError(error, "upsert");
    }
  }
}

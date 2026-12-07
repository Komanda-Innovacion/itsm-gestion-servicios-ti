import { supabase } from "@/integrations/supabase/client";
import type { Supplier, SupplierContact, SupplierWithContacts } from "@/types/supplier";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

// Función para obtener todos los proveedores
export const fetchSuppliers = async (): Promise<Supplier[]> => {
  try {
    const { data, error } = await supabase.from("suppliers").select("*").order("name");

    if (error) throw error;
    return (data ?? []) as Supplier[];
  } catch (error) {
    console.error("Error fetching suppliers:", error);
    return [];
  }
};

// Función para obtener un proveedor por ID
export const fetchSupplierById = async (supplierId: string): Promise<Supplier | null> => {
  try {
    const { data, error } = await supabase
      .from("suppliers")
      .select("*")
      .eq("id", supplierId)
      .single();

    if (error) throw error;
    return data as Supplier;
  } catch (error) {
    console.error("Error fetching supplier:", error);
    return null;
  }
};

interface SupplierSearchOptions {
  search?: string;
  ciudad?: string;
  soloActivos?: boolean;
  soloConRfc?: boolean;
}

function applySupplierFilters(
  query: ReturnType<typeof supabase.from>,
  opts: SupplierSearchOptions,
) {
  let q = query;
  if (opts.soloActivos) q = q.eq("activo", true);
  if (opts.soloConRfc) q = q.not("rfc", "is", null);
  if (opts.ciudad && opts.ciudad !== "all") q = q.eq("ciudad", opts.ciudad);
  return q;
}

// Directorio: proveedores + contactos + conteo de compras
export const fetchSuppliersDirectory = async (
  opts: SupplierSearchOptions = {},
): Promise<SupplierWithContacts[]> => {
  const base = supabase.from("suppliers").select("*, contacts:supplier_contacts(*)").order("name");

  const { data, error } = await applySupplierFilters(base, opts);
  if (error) throw error;

  let rows = ((data ?? []) as unknown as (Supplier & { contacts: SupplierContact[] })[]).map(
    (s) => ({
      ...s,
      contacts: (s.contacts ?? []).sort(
        (a, b) =>
          Number(b.es_principal) - Number(a.es_principal) || a.nombre.localeCompare(b.nombre),
      ),
      principalContact:
        (s.contacts ?? []).find((c) => c.es_principal) ?? (s.contacts ?? [])[0] ?? null,
    }),
  );

  const term = (opts.search ?? "").trim().toLowerCase();
  if (term) {
    rows = rows.filter((s) => {
      const hay = [
        s.name,
        s.rfc ?? "",
        s.razon_social ?? "",
        s.ciudad ?? "",
        s.email_general ?? "",
        s.email ?? "",
        s.contact_person ?? "",
        ...(s.contacts ?? []).flatMap((c) => [
          c.nombre,
          c.email ?? "",
          c.telefono ?? "",
          c.puesto ?? "",
        ]),
      ]
        .join(" ")
        .toLowerCase();
      return term.split(/\s+/).every((t) => hay.includes(t));
    });
  }

  // Conteo de compras por proveedor (para KPI / ficha)
  try {
    const ids = rows.map((r) => r.id);
    if (ids.length > 0) {
      const { data: purchases } = await supabase
        .from("purchases")
        .select("supplier_id")
        .in("supplier_id", ids);
      const counts = new Map<string, number>();
      ((purchases ?? []) as { supplier_id: string }[]).forEach((p) => {
        counts.set(p.supplier_id, (counts.get(p.supplier_id) ?? 0) + 1);
      });
      rows = rows.map((r) => ({ ...r, purchasesCount: counts.get(r.id) ?? 0 }));
    }
  } catch {
    // Si falla el conteo, no bloquea el directorio
  }

  return rows;
};

// Directorio paginado en servidor
export const fetchSuppliersDirectoryPage = async (
  opts: SupplierSearchOptions = {},
  pagination: PaginationParams = {},
): Promise<PaginatedResult<SupplierWithContacts>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("suppliers")
    .select("*, contacts:supplier_contacts(*)", { count: "exact" })
    .order("name");

  if (opts.soloActivos) query = query.eq("activo", true);
  if (opts.soloConRfc) query = query.not("rfc", "is", null);
  if (opts.ciudad && opts.ciudad !== "all") query = query.eq("ciudad", opts.ciudad);

  const term = (opts.search ?? "").trim();
  if (term) {
    const pattern = `%${term}%`;
    query = query.or(
      `name.ilike.${pattern},rfc.ilike.${pattern},razon_social.ilike.${pattern},ciudad.ilike.${pattern},email_general.ilike.${pattern},contact_person.ilike.${pattern}`,
    );
  }

  const { data, error, count } = await query.range(from, to);
  if (error) throw error;

  let rows = ((data ?? []) as unknown as (Supplier & { contacts: SupplierContact[] })[]).map(
    (s) => ({
      ...s,
      contacts: (s.contacts ?? []).sort(
        (a, b) =>
          Number(b.es_principal) - Number(a.es_principal) || a.nombre.localeCompare(b.nombre),
      ),
      principalContact:
        (s.contacts ?? []).find((c) => c.es_principal) ?? (s.contacts ?? [])[0] ?? null,
    }),
  );

  // Conteo de compras por proveedor para los proveedores de la página actual
  try {
    const ids = rows.map((r) => r.id);
    if (ids.length > 0) {
      const { data: purchases } = await supabase
        .from("purchases")
        .select("supplier_id")
        .in("supplier_id", ids);
      const counts = new Map<string, number>();
      ((purchases ?? []) as { supplier_id: string }[]).forEach((p) => {
        counts.set(p.supplier_id, (counts.get(p.supplier_id) ?? 0) + 1);
      });
      rows = rows.map((r) => ({ ...r, purchasesCount: counts.get(r.id) ?? 0 }));
    }
  } catch {
    // Si falla el conteo, no bloquea el directorio
  }

  return buildPaginatedResult(rows, count ?? 0, page, pageSize);
};

export const fetchSupplierContacts = async (supplierId: string): Promise<SupplierContact[]> => {
  const { data, error } = await supabase
    .from("supplier_contacts")
    .select("*")
    .eq("supplier_id", supplierId)
    .order("es_principal", { ascending: false })
    .order("nombre");
  if (error) throw error;
  return (data ?? []) as SupplierContact[];
};

export const createSupplierContact = async (
  supplierId: string,
  payload: Omit<SupplierContact, "id" | "supplier_id" | "created_at" | "updated_at">,
) => {
  const { data, error } = await supabase
    .from("supplier_contacts")
    .insert({ ...payload, supplier_id: supplierId })
    .select()
    .single();
  if (error) throw error;
  return data as SupplierContact;
};

export const updateSupplierContact = async (
  contactId: string,
  payload: Partial<Omit<SupplierContact, "id" | "supplier_id" | "created_at" | "updated_at">>,
) => {
  const { data, error } = await supabase
    .from("supplier_contacts")
    .update(payload)
    .eq("id", contactId)
    .select()
    .single();
  if (error) throw error;
  return data as SupplierContact;
};

export const deleteSupplierContact = async (contactId: string) => {
  const { error } = await supabase.from("supplier_contacts").delete().eq("id", contactId);
  if (error) throw error;
};

export const setPrincipalContact = async (contactId: string, supplierId: string) => {
  // El trigger ensure_single_principal_contact desmarca los demás
  const { error } = await supabase
    .from("supplier_contacts")
    .update({ es_principal: true })
    .eq("id", contactId)
    .eq("supplier_id", supplierId);
  if (error) throw error;
};

export const fetchSupplierCities = async (): Promise<string[]> => {
  const { data, error } = await supabase
    .from("suppliers")
    .select("ciudad")
    .not("ciudad", "is", null);
  if (error) return [];
  const set = new Set<string>();
  ((data ?? []) as { ciudad: string | null }[]).forEach((r) => {
    if (r.ciudad?.trim()) set.add(r.ciudad.trim());
  });
  return [...set].sort((a, b) => a.localeCompare(b, "es"));
};

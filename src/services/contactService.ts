import { supabase } from "@/integrations/supabase/client";
import { Contact, ContactBranch, AccessibleBranch } from "@/types/helpdesk";
import { buildIlikeOrFilter, sanitizeSearchTerm } from "@/lib/postgrestSearch";

/** Datos para crear un contacto al vuelo (Create on the fly) desde un formulario. */
export interface CreateOnTheFlyInput {
  fullName: string;
  email?: string | null;
  phone?: string | null;
  role?: Contact["role"];
  notes?: string | null;
  /** Cuenta existente (se excluye si se crea una nueva). */
  accountId?: string | null;
  /** Nombre comercial para crear la cuenta en el mismo alta. */
  newAccountName?: string | null;
  /** Sucursal existente de la cuenta (se excluye si se crea una nueva). */
  branchId?: string | null;
  /** Nombre para crear la sucursal en el mismo alta. */
  newBranchName?: string | null;
  allBranchesAccess?: boolean;
}

/** Resultado del alta al vuelo: contacto ya registrado y sucursal asociada. */
export interface CreateOnTheFlyResult {
  contactId: string;
  accountId: string;
  branchId: string | null;
  contact: Contact;
}

export const contactService = {
  async fetchAll(): Promise<Contact[]> {
    const { data, error } = await supabase
      .from("contacts")
      .select(`
        *,
        accounts!inner(commercial_name),
        contact_branches(
          branch_id,
          branches(name)
        )
      `)
      .eq("is_active", true)
      .order("full_name");

    if (error) throw error;
    return data as any as Contact[];
  },

  async fetchByAccount(accountId: string): Promise<Contact[]> {
    const { data, error } = await supabase
      .from("contacts")
      .select("*")
      .eq("account_id", accountId)
      .eq("is_active", true)
      .order("full_name");

    if (error) throw error;
    return data as Contact[];
  },

  async fetchById(id: string): Promise<Contact | null> {
    const { data, error } = await supabase
      .from("contacts")
      .select(`
        *,
        accounts!inner(commercial_name)
      `)
      .eq("id", id)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as any as Contact;
  },

  async fetchWithBranches(id: string): Promise<(Contact & { contact_branches: ContactBranch[] }) | null> {
    const { data, error } = await supabase
      .from("contacts")
      .select(`
        *,
        accounts!inner(commercial_name),
        contact_branches(
          *,
          branches!inner(
            *,
            accounts!inner(commercial_name)
          )
        )
      `)
      .eq("id", id)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as any;
  },

  async create(contact: Partial<Contact>): Promise<Contact> {
    const { data, error } = await supabase
      .from("contacts")
      .insert(contact as any)
      .select()
      .single();

    if (error) throw error;
    return data as Contact;
  },

  async update(id: string, updates: Partial<Contact>): Promise<Contact> {
    const { data, error } = await supabase
      .from("contacts")
      .update(updates as any)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data as Contact;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from("contacts").delete().eq("id", id);
    if (error) throw error;
  },

  /** Asignar sucursales a un contacto (reemplaza las existentes) */
  async assignBranches(contactId: string, branchIds: string[]): Promise<void> {
    // Eliminar asignaciones actuales
    const { error: deleteError } = await supabase
      .from("contact_branches")
      .delete()
      .eq("contact_id", contactId);

    if (deleteError) throw deleteError;

    // Insertar nuevas asignaciones
    if (branchIds.length > 0) {
      const { error: insertError } = await supabase
        .from("contact_branches")
        .insert(
          branchIds.map((branchId) => ({ contact_id: contactId, branch_id: branchId }))
        );

      if (insertError) throw insertError;
    }
  },

  /** Obtener sucursales accesibles por un contacto (vía RPC) */
  async getAccessibleBranches(contactId: string): Promise<AccessibleBranch[]> {
    const { data, error } = await supabase.rpc("get_contact_accessible_branches", {
      p_contact_id: contactId,
    });

    if (error) throw error;
    return data as AccessibleBranch[];
  },

  /**
   * Búsqueda remota de contactos para autocomplete con lookup (typeahead):
   * coincide por nombre, teléfono, correo o nombre comercial de la cuenta.
   */
  async searchRemote(query: string, limit = 10): Promise<Contact[]> {
    const term = sanitizeSearchTerm(query);
    if (!term) return [];

    const orFilter = buildIlikeOrFilter(term, ["full_name", "email", "phone"]);
    if (!orFilter) return [];

    const baseSelect = `
        *,
        accounts!inner(commercial_name)
      `;

    const direct = await supabase
      .from("contacts")
      .select(baseSelect)
      .eq("is_active", true)
      .or(orFilter)
      .order("full_name")
      .limit(limit);

    if (direct.error) throw direct.error;

    // Coincidencias por nombre de cuenta (la columna embebida no puede ir en .or()).
    let byAccount: any[] = [];
    const { data: accounts } = await supabase
      .from("accounts")
      .select("id")
      .ilike("commercial_name", `%${term}%`)
      .limit(20);
    const accountIds = (accounts ?? []).map((a: any) => a.id).filter(Boolean);
    if (accountIds.length > 0) {
      const accRes = await supabase
        .from("contacts")
        .select(baseSelect)
        .eq("is_active", true)
        .in("account_id", accountIds)
        .order("full_name")
        .limit(limit);
      if (!accRes.error) byAccount = (accRes.data as any[]) ?? [];
    }

    const merged = [...((direct.data as any[]) ?? []), ...byAccount];
    const seen = new Set<string>();
    return merged.filter((c: any) => {
      if (!c?.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    }).slice(0, limit) as any as Contact[];
  },

  /** Buscar contactos por nombre, teléfono, correo o cuenta */
  async search(query: string, accountId?: string): Promise<Contact[]> {
    const term = sanitizeSearchTerm(query);
    if (!term) return [];

    const orFilter = buildIlikeOrFilter(term, ["full_name", "email", "phone"]);
    if (!orFilter) return [];

    const baseSelect = `
        *,
        accounts!inner(commercial_name)
      `;

    const runQuery = (accountIds?: string[]) => {
      let q = supabase
        .from("contacts")
        .select(baseSelect)
        .eq("is_active", true)
        .or(orFilter);
      if (accountId) q = q.eq("account_id", accountId);
      if (accountIds && accountIds.length > 0) q = q.in("account_id", accountIds);
      return q.order("full_name").limit(50);
    };

    // Búsqueda por campos propios del contacto
    const directPromise = runQuery();

    // Búsqueda por nombre de cuenta (solo cuando no se filtra por una cuenta fija)
    const byAccountPromise = accountId
      ? Promise.resolve({ data: [] as unknown[], error: null })
      : (async () => {
          const { data: accounts, error: accountsError } = await supabase
            .from("accounts")
            .select("id")
            .ilike("commercial_name", `%${term}%`)
            .limit(20);
          if (accountsError) return { data: [] as unknown[], error: null };
          const ids = (accounts ?? []).map((a: any) => a.id).filter(Boolean);
          if (ids.length === 0) return { data: [] as unknown[], error: null };
          const { data, error } = await supabase
            .from("contacts")
            .select(baseSelect)
            .eq("is_active", true)
            .in("account_id", ids)
            .order("full_name")
            .limit(50);
          if (error) return { data: [] as unknown[], error: null };
          return { data: data ?? [], error: null };
        })();

    const [direct, byAccount] = await Promise.all([directPromise, byAccountPromise]);
    if (direct.error) throw direct.error;

    const merged = [...((direct.data as any[]) ?? []), ...(((byAccount as any).data as any[]) ?? [])];
    const seen = new Set<string>();
    const unique = merged.filter((c: any) => {
      if (!c?.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });

    return unique.slice(0, 50) as any as Contact[];
  },

  /**
   * Crear un contacto al vuelo (Create on the fly) de forma transaccional:
   * opcionalmente crea la cuenta y/o la sucursal, inserta el contacto y lo
   * asigna a la sucursal. Vía RPC SECURITY DEFINER porque la RLS de las tablas
   * B2B solo permite escritura a admin/owner y los técnicos (que registran
   * tickets y atenciones telefónicas) también necesitan dar de alta clientes.
   */
  async createOnTheFly(input: CreateOnTheFlyInput): Promise<CreateOnTheFlyResult> {
    const { data, error } = await supabase.rpc("create_contact_on_the_fly", {
      p_full_name: input.fullName,
      p_email: input.email ?? null,
      p_phone: input.phone ?? null,
      p_role: input.role ?? "operator",
      p_notes: input.notes ?? null,
      p_account_id: input.accountId ?? null,
      p_new_account_name: input.newAccountName ?? null,
      p_branch_id: input.branchId ?? null,
      p_new_branch_name: input.newBranchName ?? null,
      p_all_branches_access: input.allBranchesAccess ?? false,
    });

    if (error) throw error;

    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.contact_id) throw new Error("La creación al vuelo no devolvió el contacto creado.");

    const contact = await this.fetchById(row.contact_id);
    if (!contact) throw new Error("No se pudo leer el contacto recién creado.");

    return {
      contactId: row.contact_id,
      accountId: row.account_id,
      branchId: row.branch_id ?? null,
      contact,
    };
  },
};
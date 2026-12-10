import { supabase } from "@/integrations/supabase/client";
import { Contact, ContactBranch, AccessibleBranch } from "@/types/helpdesk";

export const contactService = {
  async fetchAll(): Promise<Contact[]> {
    const { data, error } = await supabase
      .from("contacts")
      .select(`
        *,
        accounts!inner(commercial_name)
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

  /** Buscar contactos por nombre/email */
  async search(query: string, accountId?: string): Promise<Contact[]> {
    let q = supabase
      .from("contacts")
      .select(`
        *,
        accounts!inner(commercial_name)
      `)
      .eq("is_active", true)
      .or(`full_name.ilike.%${query}%,email.ilike.%${query}%`);

    if (accountId) q = q.eq("account_id", accountId);

    const { data, error } = await q.order("full_name");
    if (error) throw error;
    return data as any as Contact[];
  },
};
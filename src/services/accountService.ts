import { supabase } from "@/integrations/supabase/client";
import { Account } from "@/types/helpdesk";
import { buildIlikeOrFilter, sanitizeSearchTerm } from "@/lib/postgrestSearch";

export const accountService = {
  async fetchAll(): Promise<Account[]> {
    const { data, error } = await supabase
      .from("accounts")
      .select("*")
      .order("commercial_name");

    if (error) throw error;
    return data as Account[];
  },

  async fetchById(id: string): Promise<Account | null> {
    const { data, error } = await supabase
      .from("accounts")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      if (error.code === "PGRST116") return null;
      throw error;
    }
    return data as Account;
  },

  async create(account: Partial<Account>): Promise<Account> {
    const { data, error } = await supabase
      .from("accounts")
      .insert(account as any)
      .select()
      .single();

    if (error) throw error;
    return data as Account;
  },

  async update(id: string, updates: Partial<Account>): Promise<Account> {
    const { data, error } = await supabase
      .from("accounts")
      .update(updates as any)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data as Account;
  },

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from("accounts").delete().eq("id", id);
    if (error) throw error;
  },

  async search(query: string, limit = 10): Promise<Account[]> {
    const term = sanitizeSearchTerm(query);
    if (!term) return [];
    const { data, error } = await supabase
      .from("accounts")
      .select("*")
      .or(buildIlikeOrFilter(term, ["commercial_name", "legal_name", "rfc"]))
      .order("commercial_name")
      .limit(limit);

    if (error) throw error;
    return data as Account[];
  },
};
import { supabase } from "@/integrations/supabase/client";
import { TicketCategory } from "@/types/helpdesk";

export const ticketCategoryService = {
  async fetchCategories() {
    const { data, error } = await supabase
      .from("ticket_categories" as any)
      .select("id, name, color, description, keywords, requires_asset, created_at, updated_at")
      .order("name");

    if (error) throw error;
    return data as any as TicketCategory[];
  },

  async createCategory(categoryData: Partial<TicketCategory>) {
    const { data, error } = await supabase
      .from("ticket_categories" as any)
      .insert(categoryData)
      .select()
      .single();

    if (error) throw error;
    return data as any as TicketCategory;
  },

  async updateCategory(categoryId: string, updates: Partial<TicketCategory>) {
    const { data, error } = await supabase
      .from("ticket_categories" as any)
      .update(updates)
      .eq("id", categoryId)
      .select()
      .single();

    if (error) throw error;
    return data as any as TicketCategory;
  },

  async deleteCategory(categoryId: string) {
    const { error } = await supabase
      .from("ticket_categories" as any)
      .delete()
      .eq("id", categoryId);

    if (error) throw error;
  },
};

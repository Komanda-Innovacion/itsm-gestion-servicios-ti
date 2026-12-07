import { supabase } from "@/integrations/supabase/client";

export interface PredefinedResponse {
  id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export const predefinedResponseService = {
  async fetchResponses(): Promise<PredefinedResponse[]> {
    const { data, error } = await supabase
      .from("predefined_responses")
      .select("*")
      .order("title", { ascending: true });

    if (error) throw error;
    return data || [];
  },

  async createResponse(title: string, content: string): Promise<PredefinedResponse> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const { data, error } = await supabase
      .from("predefined_responses")
      .insert({ user_id: user.id, title, content })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async updateResponse(id: string, title: string, content: string): Promise<PredefinedResponse> {
    const { data, error } = await supabase
      .from("predefined_responses")
      .update({ title, content })
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteResponse(id: string): Promise<void> {
    const { error } = await supabase.from("predefined_responses").delete().eq("id", id);

    if (error) throw error;
  },
};

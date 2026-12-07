import { supabase } from "@/integrations/supabase/client";
import type { KnowledgeConfig } from "@/types/ai-assistant";

export const aiConfigService = {
  async getAll(): Promise<KnowledgeConfig[]> {
    const { data, error } = await supabase.from("knowledge_config").select("*").order("clave");
    if (error) throw error;
    return data as KnowledgeConfig[];
  },

  async getByKey(clave: string): Promise<string | null> {
    const { data, error } = await supabase
      .from("knowledge_config")
      .select("valor")
      .eq("clave", clave)
      .single();
    if (error) return null;
    return (data as any)?.valor || null;
  },

  async update(clave: string, valor: string): Promise<void> {
    const { error } = await supabase
      .from("knowledge_config")
      .upsert({ clave, valor }, { onConflict: "clave" });
    if (error) throw error;
  },

  async updateBatch(configs: { clave: string; valor: string }[]): Promise<void> {
    const { error } = await supabase
      .from("knowledge_config")
      .upsert(configs, { onConflict: "clave" });
    if (error) throw error;
  },
};

import { supabase } from "@/integrations/supabase/client";

export interface IndexResult {
  articles_imported: number;
  news_imported: number;
  newsletters_imported: number;
  chunks_created: number;
  errors: string[];
  duration_ms: number;
}

export const indexerService = {
  async importAllExisting(): Promise<IndexResult> {
    const { data, error } = await supabase.functions.invoke("ai-index-existing");

    if (error) throw new Error(`Index error: ${error.message}`);
    return data as IndexResult;
  },
};

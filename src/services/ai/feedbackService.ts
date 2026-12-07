import { supabase } from "@/integrations/supabase/client";
import type { KnowledgeFeedback } from "@/types/ai-assistant";

export const feedbackService = {
  async submit(feedback: {
    query_id?: string;
    fue_util: boolean;
    comentario?: string;
  }): Promise<KnowledgeFeedback> {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data, error } = await supabase
      .from("knowledge_feedback")
      .insert({
        query_id: feedback.query_id,
        usuario_id: user?.id,
        fue_util: feedback.fue_util,
        comentario: feedback.comentario,
      } as any)
      .select()
      .single();

    if (error) throw error;
    return data as KnowledgeFeedback;
  },
};

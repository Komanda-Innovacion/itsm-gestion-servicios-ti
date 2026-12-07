import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";

export interface TicketTask {
  id: string;
  ticket_id: string;
  title: string;
  completed: boolean;
  created_by?: string;
  created_at?: string;
  completed_at?: string | null;
  position: number;
}

export const ticketTaskService = {
  async fetchTasks(ticketId: string): Promise<TicketTask[]> {
    const { data, error } = await supabase
      .from("ticket_tasks")
      .select("*")
      .eq("ticket_id", ticketId)
      .order("position", { ascending: true });

    if (error) throw error;
    return data as TicketTask[];
  },

  async addTask(ticketId: string, title: string): Promise<TicketTask> {
    const { data: userData } = await supabase.auth.getUser();

    // Get the max position for this ticket
    const { data: maxPosData } = await supabase
      .from("ticket_tasks")
      .select("position")
      .eq("ticket_id", ticketId)
      .order("position", { ascending: false })
      .limit(1);

    const nextPosition =
      maxPosData && maxPosData.length > 0
        ? (maxPosData[0] as { position: number }).position + 1
        : 0;

    const { data, error } = await supabase
      .from("ticket_tasks")
      .insert({
        ticket_id: ticketId,
        title: title.trim(),
        created_by: userData.user?.id,
        position: nextPosition,
      })
      .select()
      .single();

    if (error) throw error;
    return data as TicketTask;
  },

  async toggleTask(taskId: string, completed: boolean): Promise<void> {
    const { error } = await supabase
      .from("ticket_tasks")
      .update({
        completed,
        completed_at: completed ? nowUTC() : null,
      })
      .eq("id", taskId);

    if (error) throw error;
  },

  async deleteTask(taskId: string): Promise<void> {
    const { error } = await supabase.from("ticket_tasks").delete().eq("id", taskId);

    if (error) throw error;
  },
};

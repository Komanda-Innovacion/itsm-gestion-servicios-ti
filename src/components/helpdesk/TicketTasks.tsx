import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { ListTodo, Trash2, Loader2 } from "lucide-react";
import { ticketTaskService, TicketTask } from "@/services/ticketTaskService";
import { toast } from "sonner";

interface TicketTasksProps {
  ticketId: string;
}

export function TicketTasks({ ticketId }: TicketTasksProps) {
  const [newTask, setNewTask] = useState("");
  const queryClient = useQueryClient();

  const { data: tasks = [], isLoading } = useQuery({
    queryKey: ["ticket-tasks", ticketId],
    queryFn: () => ticketTaskService.fetchTasks(ticketId),
  });

  const addTaskMutation = useMutation({
    mutationFn: (title: string) => ticketTaskService.addTask(ticketId, title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket-tasks", ticketId] });
      setNewTask("");
    },
    onError: () => {
      toast.error("Error al agregar la tarea");
    },
  });

  const toggleTaskMutation = useMutation({
    mutationFn: ({ taskId, completed }: { taskId: string; completed: boolean }) =>
      ticketTaskService.toggleTask(taskId, completed),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket-tasks", ticketId] });
    },
    onError: () => {
      toast.error("Error al actualizar la tarea");
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => ticketTaskService.deleteTask(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["ticket-tasks", ticketId] });
    },
    onError: () => {
      toast.error("Error al eliminar la tarea");
    },
  });

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && newTask.trim()) {
      addTaskMutation.mutate(newTask);
    }
  };

  const completedCount = tasks.filter((t: TicketTask) => t.completed).length;
  const totalCount = tasks.length;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <ListTodo className="h-5 w-5" />
          Tareas
          {totalCount > 0 && (
            <span className="text-sm font-normal text-muted-foreground ml-auto">
              {completedCount} / {totalCount}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input
          placeholder="Agregar tarea..."
          value={newTask}
          onChange={(e) => setNewTask(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={addTaskMutation.isPending}
        />

        {isLoading ? (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : tasks.length > 0 ? (
          <div className="space-y-2">
            {tasks.map((task: TicketTask) => (
              <div
                key={task.id}
                className="flex items-center gap-2 p-2 rounded-md hover:bg-muted/50 group"
              >
                <Checkbox
                  checked={task.completed}
                  onCheckedChange={(checked) =>
                    toggleTaskMutation.mutate({
                      taskId: task.id,
                      completed: checked as boolean,
                    })
                  }
                  disabled={toggleTaskMutation.isPending}
                />
                <span
                  className={`flex-1 text-sm ${
                    task.completed ? "line-through text-muted-foreground" : ""
                  }`}
                >
                  {task.title}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => deleteTaskMutation.mutate(task.id)}
                  disabled={deleteTaskMutation.isPending}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground text-center py-2">No hay tareas</p>
        )}
      </CardContent>
    </Card>
  );
}

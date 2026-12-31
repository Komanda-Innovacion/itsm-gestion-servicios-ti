import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { MessageSquareText, Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import {
  predefinedResponseService,
  PredefinedResponse,
} from "@/services/predefinedResponseService";

interface PredefinedResponsesPopoverProps {
  onSelectResponse: (content: string) => void;
}

export function PredefinedResponsesPopover({ onSelectResponse }: PredefinedResponsesPopoverProps) {
  const [open, setOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"add" | "edit" | "list" | null>(null);
  const [selectedResponse, setSelectedResponse] = useState<PredefinedResponse | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const queryClient = useQueryClient();

  const { data: responses = [], isLoading } = useQuery({
    queryKey: ["predefined-responses"],
    queryFn: predefinedResponseService.fetchResponses,
  });

  const createMutation = useMutation({
    mutationFn: () => predefinedResponseService.createResponse(title, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["predefined-responses"] });
      toast.success("Respuesta predefinida creada");
      resetForm();
    },
    onError: () => toast.error("Error al crear la respuesta"),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      predefinedResponseService.updateResponse(selectedResponse!.id, title, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["predefined-responses"] });
      toast.success("Respuesta actualizada");
      resetForm();
    },
    onError: () => toast.error("Error al actualizar la respuesta"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => predefinedResponseService.deleteResponse(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["predefined-responses"] });
      toast.success("Respuesta eliminada");
    },
    onError: () => toast.error("Error al eliminar la respuesta"),
  });

  const resetForm = () => {
    setDialogMode(null);
    setSelectedResponse(null);
    setTitle("");
    setContent("");
  };

  const handleSelectResponse = (response: PredefinedResponse) => {
    onSelectResponse(response.content);
    setOpen(false);
  };

  const handleAddClick = () => {
    setTitle("");
    setContent("");
    setDialogMode("add");
  };

  const handleEditClick = () => {
    setDialogMode("list");
  };

  const handleEditResponse = (response: PredefinedResponse) => {
    setSelectedResponse(response);
    setTitle(response.title);
    setContent(response.content);
    setDialogMode("edit");
  };

  const handleSave = () => {
    if (!title.trim() || !content.trim()) {
      toast.error("Título y contenido son requeridos");
      return;
    }
    if (dialogMode === "add") {
      createMutation.mutate();
    } else if (dialogMode === "edit") {
      updateMutation.mutate();
    }
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" type="button" title="Respuestas predefinidas">
            <MessageSquareText className="h-5 w-5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className="ki-portal z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-[#171C2A] p-0 text-slate-100 shadow-2xl shadow-black/60"
          align="start"
          avoidCollisions
        >
          <div className="border-b border-white/[0.06] p-3">
            <h4 className="type-section-title">Respuestas predefinidas</h4>
          </div>

          <ScrollArea className="h-48">
            {isLoading ? (
              <div className="p-4 text-center text-sm text-muted-foreground">Cargando...</div>
            ) : responses.length === 0 ? (
              <div className="p-4 text-center text-sm text-muted-foreground">
                No hay respuestas predefinidas
              </div>
            ) : (
              <div className="p-1">
                {responses.map((response) => (
                  <button
                    key={response.id}
                    onClick={() => handleSelectResponse(response)}
                    className="w-full text-left px-3 py-2 text-sm rounded-md hover:bg-accent transition-colors"
                  >
                    {response.title}
                  </button>
                ))}
              </div>
            )}
          </ScrollArea>

          <Separator />

          <div className="p-2 space-y-1">
            <button
              onClick={handleAddClick}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-accent transition-colors"
            >
              <Plus className="h-4 w-4" />
              Agregar respuesta
            </button>
            <button
              onClick={handleEditClick}
              className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-md hover:bg-accent transition-colors"
            >
              <Pencil className="h-4 w-4" />
              Editar respuestas
            </button>
          </div>
        </PopoverContent>
      </Popover>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogMode === "add" || dialogMode === "edit"} onOpenChange={() => resetForm()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogMode === "add" ? "Agregar Respuesta Predefinida" : "Editar Respuesta"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="title">Título</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Saludo inicial"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content">Contenido</Label>
              <Textarea
                id="content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Escribe el contenido de la respuesta..."
                rows={5}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={resetForm}>
              Cancelar
            </Button>
            <Button
              onClick={handleSave}
              disabled={createMutation.isPending || updateMutation.isPending}
            >
              {dialogMode === "add" ? "Crear" : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* List Dialog for Editing */}
      <Dialog open={dialogMode === "list"} onOpenChange={() => resetForm()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gestionar Respuestas</DialogTitle>
          </DialogHeader>

          <ScrollArea className="h-64">
            {responses.length === 0 ? (
              <div className="text-center text-sm text-muted-foreground py-8">
                No hay respuestas para editar
              </div>
            ) : (
              <div className="space-y-2">
                {responses.map((response) => (
                  <div
                    key={response.id}
                    className="flex items-center justify-between p-3 rounded-md border"
                  >
                    <span className="text-sm font-medium truncate flex-1">{response.title}</span>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleEditResponse(response)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => deleteMutation.mutate(response.id)}
                        disabled={deleteMutation.isPending}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={resetForm}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

import { useState, useEffect } from "react";
import { HelpdeskNews } from "@/types/helpdesk";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useMutation, useQuery } from "@tanstack/react-query";
import { helpdeskNewsService } from "@/services/helpdeskNewsService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";

interface EditNewsDialogProps {
  news: HelpdeskNews;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewsUpdated: () => void;
}

export function EditNewsDialog({ news, open, onOpenChange, onNewsUpdated }: EditNewsDialogProps) {
  const [title, setTitle] = useState(news.title);
  const [content, setContent] = useState(news.content);
  const [categoryId, setCategoryId] = useState(news.category_id || "");

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  useEffect(() => {
    if (open) {
      setTitle(news.title);
      setContent(news.content);
      setCategoryId(news.category_id || "");
    }
  }, [open, news]);

  const updateMutation = useMutation({
    mutationFn: () =>
      helpdeskNewsService.updateNews(news.id, {
        title,
        content,
        category_id: categoryId || null,
      }),
    onSuccess: () => {
      toast.success("Noticia actualizada correctamente");
      onNewsUpdated();
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Error al actualizar la noticia");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    updateMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Editar Noticia</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-title">Título</Label>
            <Input
              id="edit-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título de la noticia"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-category">Categoría</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona una categoría (opcional)" />
              </SelectTrigger>
              <SelectContent>
                {categories?.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    <div className="flex items-center gap-2">
                      <div
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: category.color }}
                      />
                      {category.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-content">Contenido</Label>
            <Textarea
              id="edit-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Contenido de la noticia"
              rows={8}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={updateMutation.isPending || !title.trim() || !content.trim()}
            >
              {updateMutation.isPending ? "Guardando..." : "Guardar Cambios"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

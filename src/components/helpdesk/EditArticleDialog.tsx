import { useState, useEffect } from "react";
import { KnowledgeArticle } from "@/types/helpdesk";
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
import { Checkbox } from "@/components/ui/checkbox";
import { useMutation, useQuery } from "@tanstack/react-query";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface EditArticleDialogProps {
  article: KnowledgeArticle;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onArticleUpdated: () => void;
}

export function EditArticleDialog({
  article,
  open,
  onOpenChange,
  onArticleUpdated,
}: EditArticleDialogProps) {
  const [title, setTitle] = useState(article.title);
  const [content, setContent] = useState(article.content);
  const [categoryId, setCategoryId] = useState(article.category_id || "");
  const [published, setPublished] = useState(article.published);
  const [esPublico, setEsPublico] = useState(article.es_publico ?? false);

  const { data: categories = [] } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  useEffect(() => {
    if (open) {
      setTitle(article.title);
      setContent(article.content);
      setCategoryId(article.category_id || "");
      setPublished(article.published);
      setEsPublico(article.es_publico ?? false);
    }
  }, [open, article]);

  const updateMutation = useMutation({
    mutationFn: () =>
      knowledgeArticleService.updateArticle(article.id, {
        title,
        content,
        category_id: categoryId || null,
        published,
        es_publico: esPublico,
      }),
    onSuccess: () => {
      toast.success("Artículo actualizado correctamente");
      onArticleUpdated();
      onOpenChange(false);
    },
  });

  // Manejo de errores
  useEffect(() => {
    if (updateMutation.isError) {
      toast.error("Error al actualizar el artículo");
    }
  }, [updateMutation.isError]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    updateMutation.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>Editar Artículo</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-article-title">Título</Label>
            <Input
              id="edit-article-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Título del artículo"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-article-category">Categoría</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar categoría" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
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
            <Label htmlFor="edit-article-content">Contenido</Label>
            <Textarea
              id="edit-article-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Contenido del artículo"
              rows={10}
            />
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="edit-article-published"
              checked={published}
              onCheckedChange={(checked) => setPublished(checked as boolean)}
            />
            <Label htmlFor="edit-article-published" className="cursor-pointer">
              Publicar artículo
            </Label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="edit-article-es-publico"
              checked={esPublico}
              onCheckedChange={(checked) => setEsPublico(checked as boolean)}
              disabled={!published}
            />
            <Label
              htmlFor="edit-article-es-publico"
              className={cn("text-sm font-normal", published && "cursor-pointer")}
            >
              Visible en el Portal de Soporte (público)
            </Label>
          </div>
          {!published && (
            <p className="text-xs text-muted-foreground">
              Publica el artículo para poder hacerlo visible en el portal.
            </p>
          )}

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

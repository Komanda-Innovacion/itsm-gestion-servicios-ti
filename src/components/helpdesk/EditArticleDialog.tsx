import { useState, useEffect } from "react";
import { KnowledgeArticle } from "@/types/helpdesk";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useMutation, useQuery } from "@tanstack/react-query";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { MarkdownEditor } from "./MarkdownEditor";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_BUTTON_PRIMARY,
  TICKET_INPUT,
  TICKET_LABEL,
  TICKET_MODAL_BODY,
  TICKET_MODAL_CONTENT,
  TICKET_MODAL_DESCRIPTION,
  TICKET_MODAL_FOOTER,
  TICKET_MODAL_HEADER,
  TICKET_MODAL_TITLE,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
} from "./ticketModalStyles";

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
      <DialogContent className={TICKET_MODAL_CONTENT}>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className={TICKET_MODAL_HEADER}>
            <DialogTitle className={TICKET_MODAL_TITLE}>Editar Artículo</DialogTitle>
            <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
              Actualiza el contenido o la visibilidad del artículo.
            </DialogDescription>
          </DialogHeader>

          <div className={cn(TICKET_MODAL_BODY, "space-y-4")}>
            <div className="space-y-2">
              <Label htmlFor="edit-article-title" className={TICKET_LABEL}>
                Título
              </Label>
              <Input
                id="edit-article-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título del artículo"
                className={TICKET_INPUT}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-article-category" className={TICKET_LABEL}>
                Categoría
              </Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id="edit-article-category" className={TICKET_SELECT_TRIGGER}>
                  <SelectValue placeholder="Seleccionar categoría" />
                </SelectTrigger>
                <SelectContent className={TICKET_SELECT_CONTENT}>
                  {categories.map((category) => (
                    <SelectItem
                      key={category.id}
                      value={category.id}
                      className={TICKET_SELECT_ITEM}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: category.color || "#64748b" }}
                        />
                        {category.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-article-content" className={TICKET_LABEL}>
                Contenido
              </Label>
              <MarkdownEditor
                id="edit-article-content"
                value={content}
                onChange={setContent}
                placeholder="Contenido del artículo"
              />
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
                <div className="min-w-0">
                  <Label
                    htmlFor="edit-article-published"
                    className="block cursor-pointer text-sm font-medium text-slate-200"
                  >
                    Publicar artículo
                  </Label>
                  <p className="truncate text-xs text-slate-400">Visible de inmediato para los agentes.</p>
                </div>
                <Switch
                  id="edit-article-published"
                  checked={published}
                  onCheckedChange={setPublished}
                  className="data-[state=checked]:bg-indigo-600"
                />
              </div>

              <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
                <div className="min-w-0">
                  <Label
                    htmlFor="edit-article-es-publico"
                    className={cn(
                      "block text-sm font-medium text-slate-200",
                      published ? "cursor-pointer" : "cursor-not-allowed opacity-60",
                    )}
                  >
                    Visible en el Portal de Soporte
                  </Label>
                  <p className="truncate text-xs text-slate-400">
                    {published
                      ? "Público para clientes en el portal."
                      : "Publica el artículo para habilitar esta opción."}
                  </p>
                </div>
                <Switch
                  id="edit-article-es-publico"
                  checked={esPublico}
                  onCheckedChange={setEsPublico}
                  disabled={!published}
                  className="data-[state=checked]:bg-indigo-600"
                />
              </div>
            </div>
          </div>

          <DialogFooter className={TICKET_MODAL_FOOTER}>
            <Button
              type="button"
              variant="outline"
              className={TICKET_BUTTON_OUTLINE}
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              className={TICKET_BUTTON_PRIMARY}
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

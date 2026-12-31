import { useState, useEffect } from "react";
import { HelpdeskNews } from "@/types/helpdesk";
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
import { helpdeskNewsService } from "@/services/helpdeskNewsService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";
import { MarkdownEditor } from "./MarkdownEditor";
import { cn } from "@/lib/utils";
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
  const [highlighted, setHighlighted] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  useEffect(() => {
    if (open) {
      setTitle(news.title);
      setContent(news.content);
      setCategoryId(news.category_id || "");
      setHighlighted(false);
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
      <DialogContent className={TICKET_MODAL_CONTENT}>
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <DialogHeader className={TICKET_MODAL_HEADER}>
            <DialogTitle className={TICKET_MODAL_TITLE}>Editar Noticia</DialogTitle>
            <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
              Actualiza el contenido o la categoría de la noticia.
            </DialogDescription>
          </DialogHeader>

          <div className={cn(TICKET_MODAL_BODY, "space-y-3")}>
            <div className="space-y-2">
              <Label htmlFor="edit-title" className={TICKET_LABEL}>
                Título
              </Label>
              <Input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título de la noticia"
                className={TICKET_INPUT}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-category" className={TICKET_LABEL}>
                Categoría
              </Label>
              <Select value={categoryId} onValueChange={setCategoryId}>
                <SelectTrigger id="edit-category" className={TICKET_SELECT_TRIGGER}>
                  <SelectValue placeholder="Seleccionar categoría (opcional)" />
                </SelectTrigger>
                <SelectContent className={TICKET_SELECT_CONTENT}>
                  {categories?.map((category) => (
                    <SelectItem
                      key={category.id}
                      value={category.id}
                      className={cn(TICKET_SELECT_ITEM, "data-[highlighted]:bg-white/[0.08]")}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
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
              <Label htmlFor="edit-content" className={TICKET_LABEL}>
                Contenido
              </Label>
              <MarkdownEditor
                id="edit-content"
                value={content}
                onChange={setContent}
                placeholder="Contenido de la noticia"
                actions={["bold", "italic", "list", "link"]}
              />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2">
              <div className="min-w-0">
                <Label
                  htmlFor="edit-highlight-news"
                  className="block cursor-pointer text-sm font-medium text-slate-200"
                >
                  Destacar noticia
                </Label>
                <p className="truncate text-xs text-slate-400">
                  Fijar arriba como comunicado crítico.
                </p>
              </div>
              <Switch
                id="edit-highlight-news"
                checked={highlighted}
                onCheckedChange={setHighlighted}
                className="data-[state=checked]:bg-indigo-600"
              />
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

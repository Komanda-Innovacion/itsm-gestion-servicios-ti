import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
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

interface CreateNewsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewsCreated: () => void;
}

const DEFAULT_FORM = {
  title: "",
  content: "",
  category_id: "",
};

export function CreateNewsDialog({ open, onOpenChange, onNewsCreated }: CreateNewsDialogProps) {
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [highlighted, setHighlighted] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      helpdeskNewsService.createNews({
        title: formData.title,
        content: formData.content,
        category_id: formData.category_id || undefined,
      }),
    onSuccess: () => {
      toast.success("Noticia creada exitosamente");
      onNewsCreated();
      onOpenChange(false);
      setFormData(DEFAULT_FORM);
      setHighlighted(false);
    },
    onError: () => {
      toast.error("Error al crear la noticia");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={TICKET_MODAL_CONTENT}>
        <DialogHeader className={TICKET_MODAL_HEADER}>
          <DialogTitle className={TICKET_MODAL_TITLE}>Nueva Noticia</DialogTitle>
          <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
            Redacta un comunicado para mantener al equipo informado.
          </DialogDescription>
        </DialogHeader>

        <div className={cn(TICKET_MODAL_BODY, "space-y-3")}>
          <div className="space-y-2">
            <Label htmlFor="title" className={TICKET_LABEL}>
              Título
            </Label>
            <Input
              id="title"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Título de la noticia"
              className={TICKET_INPUT}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="category" className={TICKET_LABEL}>
              Categoría
            </Label>
            <Select
              value={formData.category_id}
              onValueChange={(value) => setFormData({ ...formData, category_id: value })}
            >
              <SelectTrigger id="category" className={TICKET_SELECT_TRIGGER}>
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
            <Label htmlFor="content" className={TICKET_LABEL}>
              Contenido
            </Label>
            <MarkdownEditor
              id="content"
              value={formData.content}
              onChange={(content) => setFormData((prev) => ({ ...prev, content }))}
              placeholder="Contenido de la noticia..."
              actions={["bold", "italic", "list", "link"]}
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2">
            <div className="min-w-0">
              <Label
                htmlFor="highlight-news"
                className="block cursor-pointer text-sm font-medium text-slate-200"
              >
                Destacar noticia
              </Label>
              <p className="truncate text-xs text-slate-400">
                Fijar arriba como comunicado crítico.
              </p>
            </div>
            <Switch
              id="highlight-news"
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
            type="button"
            className={TICKET_BUTTON_PRIMARY}
            onClick={() => createMutation.mutate()}
            disabled={!formData.title || !formData.content || createMutation.isPending}
          >
            {createMutation.isPending ? "Creando..." : "Publicar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

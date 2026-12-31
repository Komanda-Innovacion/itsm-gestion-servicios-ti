import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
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

interface CreateArticleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onArticleCreated: () => void;
  /** Precarga del formulario (ej.: proponer artículo desde un ticket cerrado). */
  prefill?: {
    title?: string;
    content?: string;
    category_id?: string;
    ticket_id?: string;
  } | null;
}

export function CreateArticleDialog({
  open,
  onOpenChange,
  onArticleCreated,
  prefill,
}: CreateArticleDialogProps) {
  const defaultForm = {
    title: "",
    content: "",
    category_id: "",
    published: false,
    es_publico: false,
  };

  const [formData, setFormData] = useState({
    ...defaultForm,
    ticket_id: null as string | null,
  });

  // Precarga cuando el diálogo se abre con datos de un ticket
  useEffect(() => {
    if (!open) return;
    if (prefill) {
      setFormData((prev) => ({
        ...prev,
        title: prefill.title ?? prev.title,
        content: prefill.content ?? prev.content,
        category_id: prefill.category_id ?? prev.category_id,
        ticket_id: prefill.ticket_id ?? prev.ticket_id,
      }));
    } else {
      setFormData({ ...defaultForm, ticket_id: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefill]);

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      knowledgeArticleService.createArticle({
        title: formData.title,
        content: formData.content,
        category_id: formData.category_id || undefined,
        published: formData.published,
        es_publico: formData.es_publico,
        ticket_id: formData.ticket_id ?? undefined,
        converted_from_ticket: Boolean(formData.ticket_id),
      }),
    onSuccess: () => {
      toast.success("Artículo creado exitosamente");
      onArticleCreated();
      onOpenChange(false);
      setFormData({ ...defaultForm, ticket_id: null });
    },
    onError: () => {
      toast.error("Error al crear el artículo");
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={TICKET_MODAL_CONTENT}>
        <DialogHeader className={TICKET_MODAL_HEADER}>
          <DialogTitle className={TICKET_MODAL_TITLE}>Nuevo Artículo</DialogTitle>
          <DialogDescription className={TICKET_MODAL_DESCRIPTION}>
            Redacta una guía técnica y decide su visibilidad.
          </DialogDescription>
        </DialogHeader>

        <div className={cn(TICKET_MODAL_BODY, "space-y-4")}>
          <div className="space-y-2">
            <Label htmlFor="title" className={TICKET_LABEL}>
              Título
            </Label>
            <Input
              id="title"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Título del artículo"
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
            <Label htmlFor="content" className={TICKET_LABEL}>
              Contenido
            </Label>
            <MarkdownEditor
              id="content"
              value={formData.content}
              onChange={(content) => setFormData((prev) => ({ ...prev, content }))}
              placeholder="Contenido del artículo..."
            />
          </div>

          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
              <div className="min-w-0">
                <Label
                  htmlFor="published"
                  className="block cursor-pointer text-sm font-medium text-slate-200"
                >
                  Publicar inmediatamente
                </Label>
                <p className="truncate text-xs text-slate-400">Visible de inmediato para los agentes.</p>
              </div>
              <Switch
                id="published"
                checked={formData.published}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, published: checked })
                }
                className="data-[state=checked]:bg-indigo-600"
              />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
              <div className="min-w-0">
                <Label
                  htmlFor="es_publico"
                  className="block cursor-pointer text-sm font-medium text-slate-200"
                >
                  Visible en el Portal de Soporte
                </Label>
                <p className="truncate text-xs text-slate-400">Público para clientes en el portal.</p>
              </div>
              <Switch
                id="es_publico"
                checked={formData.es_publico}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, es_publico: checked })
                }
                className="data-[state=checked]:bg-indigo-600"
              />
            </div>
          </div>

          {formData.ticket_id && (
            <p className="text-xs text-slate-400">
              Artículo propuesto desde un ticket cerrado: quedará enlazado a la solicitud.
            </p>
          )}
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
            {createMutation.isPending ? "Creando..." : "Crear Artículo"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

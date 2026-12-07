import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";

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
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Nuevo Artículo</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Título</Label>
            <Input
              id="title"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="Título del artículo"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="category">Categoría</Label>
            <Select
              value={formData.category_id}
              onValueChange={(value) => setFormData({ ...formData, category_id: value })}
            >
              <SelectTrigger id="category">
                <SelectValue placeholder="Seleccionar categoría (opcional)" />
              </SelectTrigger>
              <SelectContent>
                {categories?.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="content">Contenido</Label>
            <Textarea
              id="content"
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              placeholder="Contenido del artículo..."
              rows={10}
            />
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="published"
              checked={formData.published}
              onCheckedChange={(checked) =>
                setFormData({ ...formData, published: checked as boolean })
              }
            />
            <Label htmlFor="published" className="text-sm font-normal cursor-pointer">
              Publicar inmediatamente
            </Label>
          </div>

          <div className="flex items-center space-x-2">
            <Checkbox
              id="es_publico"
              checked={formData.es_publico}
              onCheckedChange={(checked) =>
                setFormData({ ...formData, es_publico: checked as boolean })
              }
            />
            <Label htmlFor="es_publico" className="text-sm font-normal cursor-pointer">
              Visible en el Portal de Soporte (público)
            </Label>
          </div>
          {formData.ticket_id && (
            <p className="text-xs text-muted-foreground">
              Artículo propuesto desde un ticket cerrado: quedará enlazado a la solicitud.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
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

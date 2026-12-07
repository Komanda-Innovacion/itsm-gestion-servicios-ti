import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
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
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import type { Ticket } from "@/types/helpdesk";

interface ConvertToKnowledgeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticket: Ticket;
  onSuccess?: () => void;
}

export function ConvertToKnowledgeDialog({
  open,
  onOpenChange,
  ticket,
  onSuccess,
}: ConvertToKnowledgeDialogProps) {
  const [titulo, setTitulo] = useState(ticket.title);
  const [descripcion, setDescripcion] = useState("");
  const [contenido, setContenido] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [etiquetas, setEtiquetas] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  /** Borrador (default, revisable por admin) o publicación inmediata. */
  const [publicar, setPublicar] = useState(false);
  /** Visible en el Portal de Soporte (Centro de Ayuda). */
  const [esPublico, setEsPublico] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    enabled: open,
  });

  const generateMutation = useMutation({
    mutationFn: async () => {
      const { data } = await supabase.functions.invoke("ai-chat", {
        body: {
          question: `Analiza el siguiente ticket de soporte y genera un borrador de artículo de conocimiento.
          
Título: ${ticket.title}
Descripción: ${ticket.description}
Estado: ${ticket.status}
Prioridad: ${ticket.priority}

Genera un artículo con:
1. Problema
2. Diagnóstico
3. Causa
4. Solución
5. Recomendaciones
6. Etiquetas sugeridas (separadas por coma)
7. Categoría sugerida

Responde en formato markdown.`,
        },
      });
      return data;
    },
    onSuccess: (data: any) => {
      setContenido(data?.respuesta || "");
      setDescripcion(ticket.description || "");
      toast.success("Borrador generado exitosamente");
    },
    onError: () => {
      setContenido(
        `## Problema\n${ticket.description}\n\n## Diagnóstico\n\n## Causa\n\n## Solución\n\n## Recomendaciones`,
      );
      setDescripcion(ticket.description || "");
      toast.error("Error al generar borrador, se creó una plantilla vacía");
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      // El artículo se crea en knowledge_articles; el trigger sync_article_to_
      // knowledge crea el documento del asistente (activo/inactivo) y otro
      // trigger lo indexa automáticamente vía ai-embedding.
      const article = await knowledgeArticleService.createArticle({
        title: titulo,
        content: contenido,
        category_id: categoriaId || undefined,
        tags: etiquetas,
        // estado publicado solo si el admin lo marca; default: borrador
        estado: publicar ? "publicado" : "borrador",
        es_publico: esPublico && publicar,
        ticket_id: ticket.id,
        converted_from_ticket: true,
        published: publicar,
      });
      return article;
    },
    onSuccess: () => {
      toast.success(
        publicar
          ? "Artículo publicado e indexed para el asistente"
          : "Borrador guardado: queda en revisión para publicarse después",
      );
      onSuccess?.();
      onOpenChange(false);
    },
    onError: () => toast.error("Error al crear el artículo"),
  });

  const addTag = () => {
    const tag = tagInput.trim().toLowerCase();
    if (tag && !etiquetas.includes(tag)) {
      setEtiquetas([...etiquetas, tag]);
      setTagInput("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            Convertir Ticket en Artículo de Conocimiento
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg bg-muted/50 p-3 text-sm">
            <p className="font-medium">Ticket: {ticket.ticket_number}</p>
            <p className="text-muted-foreground">{ticket.title}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="ai-title">Título del Artículo</Label>
            <Input id="ai-title" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Categoría</Label>
            <Select value={categoriaId} onValueChange={setCategoriaId}>
              <SelectTrigger>
                <SelectValue placeholder="Seleccionar categoría" />
              </SelectTrigger>
              <SelectContent>
                {categories?.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Etiquetas</Label>
            <div className="flex gap-2">
              <Input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="Agregar etiqueta..."
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addTag())}
              />
              <Button variant="outline" onClick={addTag} type="button">
                Agregar
              </Button>
            </div>
            {etiquetas.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {etiquetas.map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    className="cursor-pointer"
                    onClick={() => setEtiquetas(etiquetas.filter((t) => t !== tag))}
                  >
                    {tag} ×
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-6 rounded-lg border p-3">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="convert-publicar"
                checked={publicar}
                onCheckedChange={(checked) => setPublicar(checked as boolean)}
              />
              <Label htmlFor="convert-publicar" className="text-sm font-normal cursor-pointer">
                Publicar inmediatamente
              </Label>
            </div>
            <div className="flex items-center space-x-2">
              <Checkbox
                id="convert-es-publico"
                checked={esPublico}
                onCheckedChange={(checked) => setEsPublico(checked as boolean)}
                disabled={!publicar}
              />
              <Label htmlFor="convert-es-publico" className="text-sm font-normal cursor-pointer">
                Visible en el Portal de Soporte
              </Label>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Contenido del Artículo</Label>
              <Button
                variant="outline"
                size="sm"
                onClick={() => generateMutation.mutate()}
                disabled={generateMutation.isPending}
              >
                {generateMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                ) : (
                  <Sparkles className="h-4 w-4 mr-1" />
                )}
                Generar con IA
              </Button>
            </div>
            <Textarea
              value={contenido}
              onChange={(e) => setContenido(e.target.value)}
              rows={15}
              className="font-mono text-sm"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => saveMutation.mutate()}
            disabled={!titulo || !contenido || saveMutation.isPending}
          >
            {saveMutation.isPending
              ? "Guardando..."
              : publicar
                ? "Publicar Artículo"
                : "Guardar Borrador"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

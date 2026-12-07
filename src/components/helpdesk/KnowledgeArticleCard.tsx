import { useState, useEffect } from "react";
import { KnowledgeArticle } from "@/types/helpdesk";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Eye, User, UserCog, Pencil, Trash2, Calendar } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EditArticleDialog } from "./EditArticleDialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface KnowledgeArticleCardProps {
  article: KnowledgeArticle;
  onArticleUpdated: () => void;
}

export function KnowledgeArticleCard({ article, onArticleUpdated }: KnowledgeArticleCardProps) {
  const { user, isAdmin } = useAuth();
  const [showDialog, setShowDialog] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [currentViews, setCurrentViews] = useState(article.views || 0);
  const queryClient = useQueryClient();

  // Registrar vista cuando se abre el diálogo
  const registerViewMutation = useMutation({
    mutationFn: () => knowledgeArticleService.incrementViews(article.id),
    onSuccess: (newViews) => {
      setCurrentViews(newViews);
      // Invalidar queries para actualizar el contador global
      queryClient.invalidateQueries({ queryKey: ["knowledge-articles"] });
    },
  });

  // Cuando se abre el diálogo, registrar la vista
  useEffect(() => {
    if (showDialog) {
      registerViewMutation.mutate();
    }
  }, [showDialog]);

  // Actualizar vistas locales cuando cambia el artículo
  useEffect(() => {
    setCurrentViews(article.views || 0);
  }, [article.views]);

  const canEdit = isAdmin || user?.id === article.author_id || user?.id === article.responsable_id;

  const deleteMutation = useMutation({
    mutationFn: () => knowledgeArticleService.deleteArticle(article.id),
    onSuccess: () => {
      toast.success("Artículo eliminado");
      onArticleUpdated();
      queryClient.invalidateQueries({ queryKey: ["knowledge-articles"] });
    },
    onError: () => {
      toast.error("Error al eliminar el artículo");
    },
  });

  const togglePublishMutation = useMutation({
    mutationFn: () =>
      knowledgeArticleService.updateArticle(article.id, { published: !article.published }),
    onSuccess: () => {
      toast.success(article.published ? "Artículo despublicado" : "Artículo publicado");
      onArticleUpdated();
    },
    onError: () => {
      toast.error("Error al actualizar el artículo");
    },
  });

  const formattedDate = article.created_at
    ? format(new Date(article.created_at), "d 'de' MMM, yyyy", { locale: es })
    : "";

  return (
    <>
      <Card
        className="group relative overflow-hidden hover:shadow-lg transition-shadow duration-300 cursor-pointer border-l-4"
        style={{ borderLeftColor: article.ticket_categories?.color || "hsl(var(--border))" }}
        onClick={() => setShowDialog(true)}
      >
        {/* Status indicator */}
        {!article.published && (
          <div className="absolute top-3 right-3">
            <Badge variant="secondary" className="text-xs">
              Borrador
            </Badge>
          </div>
        )}

        <CardContent className="p-5">
          {/* Category */}
          {article.ticket_categories && (
            <Badge
              variant="outline"
              className="mb-3 text-xs"
              style={{
                borderColor: article.ticket_categories.color,
                color: article.ticket_categories.color,
              }}
            >
              {article.ticket_categories.name}
            </Badge>
          )}

          {/* Title */}
          <h3 className="font-semibold text-lg line-clamp-2 group-hover:text-primary transition-colors mb-2">
            {article.title}
          </h3>

          {/* Preview */}
          <p className="text-sm text-muted-foreground line-clamp-3 mb-4">{article.content}</p>

          {/* Footer */}
          <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <Eye className="h-3.5 w-3.5" />
                <span>{currentViews}</span>
              </div>
              <div className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                <span>{formattedDate}</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <User className="h-3.5 w-3.5" />
              <span className="truncate max-w-[100px]">
                {article.profiles?.full_name || article.profiles?.username || "Anónimo"}
              </span>
              {article.responsable?.full_name && article.responsable_id !== article.author_id && (
                <>
                  <UserCog className="h-3.5 w-3.5" />
                  <span className="truncate max-w-[100px]">
                    {article.responsable.full_name || article.responsable.username}
                  </span>
                </>
              )}
            </div>
          </div>
        </CardContent>

        {/* Hover overlay for action hint */}
        <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
      </Card>

      {/* Article detail dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-4xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1">
                <DialogTitle className="text-2xl">{article.title}</DialogTitle>
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {article.ticket_categories && (
                    <Badge style={{ backgroundColor: article.ticket_categories.color }}>
                      {article.ticket_categories.name}
                    </Badge>
                  )}
                  {!article.published && <Badge variant="secondary">Borrador</Badge>}
                  <span className="text-sm text-muted-foreground flex items-center gap-1">
                    <Eye className="h-3.5 w-3.5" />
                    {currentViews} vistas
                  </span>
                </div>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowEditDialog(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Editar artículo</TooltipContent>
                  </Tooltip>
                  {isAdmin && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePublishMutation.mutate();
                        }}
                      >
                        {article.published ? "Despublicar" : "Publicar"}
                      </Button>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowDeleteDialog(true);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Eliminar artículo</TooltipContent>
                      </Tooltip>
                    </>
                  )}
                </div>
              )}
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto pr-2">
            <div className="prose prose-sm max-w-none dark:prose-invert">
              <p className="whitespace-pre-wrap text-base leading-relaxed">{article.content}</p>
            </div>
          </div>

          <div className="flex-shrink-0 pt-4 border-t mt-4">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4" />
                <span>
                  Autor: {article.profiles?.full_name || article.profiles?.username || "Anónimo"}
                </span>
                {(article.responsable?.full_name || article.responsable?.username) && (
                  <span className="flex items-center gap-1">
                    <UserCog className="h-4 w-4" />
                    Responsable: {article.responsable?.full_name || article.responsable?.username}
                  </span>
                )}
              </div>
              <span>{formattedDate}</span>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar artículo?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción no se puede deshacer. El artículo "{article.title}" será eliminado
              permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteMutation.mutate()}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <EditArticleDialog
        article={article}
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
        onArticleUpdated={onArticleUpdated}
      />
    </>
  );
}

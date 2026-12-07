import { useState } from "react";
import { HelpdeskNews } from "@/types/helpdesk";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatDistanceToNow, format } from "date-fns";
import { es } from "date-fns/locale";
import { Pencil, Calendar, ChevronRight, Tag } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { EditNewsDialog } from "./EditNewsDialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";

interface NewsCardProps {
  news: HelpdeskNews;
  onNewsUpdated: () => void;
}

export function NewsCard({ news, onNewsUpdated }: NewsCardProps) {
  const [showDialog, setShowDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const { user, isAdmin } = useAuth();

  const canEdit = isAdmin || user?.id === news.author_id;

  const formattedDate = news.published_at
    ? format(new Date(news.published_at), "d 'de' MMM, yyyy", { locale: es })
    : "";

  const relativeDate = news.published_at
    ? formatDistanceToNow(new Date(news.published_at), { addSuffix: true, locale: es })
    : "";

  const categoryColor = news.ticket_categories?.color || "#3B82F6";

  return (
    <>
      <Card
        className="group relative overflow-hidden hover:shadow-lg transition-shadow duration-300 cursor-pointer border-t-4"
        style={{ borderTopColor: categoryColor }}
        onClick={() => setShowDialog(true)}
      >
        <CardContent className="p-5">
          {/* Category Badge */}
          {news.ticket_categories && (
            <Badge
              variant="secondary"
              className="mb-3 gap-1"
              style={{
                backgroundColor: `${categoryColor}15`,
                color: categoryColor,
                borderColor: categoryColor,
              }}
            >
              <Tag className="h-3 w-3" />
              {news.ticket_categories.name}
            </Badge>
          )}

          {/* Title */}
          <h3 className="font-semibold text-lg line-clamp-2 group-hover:text-primary transition-colors mb-3">
            {news.title}
          </h3>

          {/* Preview */}
          <p className="text-sm text-muted-foreground line-clamp-3 mb-4">{news.content}</p>

          {/* Footer */}
          <div className="flex items-center justify-between text-xs text-muted-foreground pt-3 border-t">
            <div className="flex items-center gap-2">
              <Avatar className="h-6 w-6">
                <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                  {(news.profiles?.full_name || news.profiles?.username || "A")
                    .charAt(0)
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="truncate max-w-[100px]">
                {news.profiles?.full_name || news.profiles?.username}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              <span>{relativeDate}</span>
            </div>
          </div>

          {/* Action buttons overlay */}
          <div className="absolute top-3 right-3 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {canEdit && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    size="icon"
                    variant="secondary"
                    className="h-8 w-8"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowEditDialog(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Editar noticia</TooltipContent>
              </Tooltip>
            )}
          </div>

          {/* Read more indicator */}
          <div className="absolute bottom-5 right-5 opacity-0 group-hover:opacity-100 transition-opacity">
            <Badge variant="secondary" className="gap-1 text-xs">
              Leer más <ChevronRight className="h-3 w-3" />
            </Badge>
          </div>
        </CardContent>

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
      </Card>

      {/* Detail Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-hidden flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <div className="flex items-center gap-2 mb-2">
              {news.ticket_categories && (
                <Badge
                  variant="secondary"
                  style={{
                    backgroundColor: `${categoryColor}15`,
                    color: categoryColor,
                    borderColor: categoryColor,
                  }}
                >
                  <Tag className="h-3 w-3 mr-1" />
                  {news.ticket_categories.name}
                </Badge>
              )}
            </div>
            <DialogTitle className="text-2xl pr-8">{news.title}</DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto">
            <div className="flex items-center gap-3 text-sm text-muted-foreground mb-6 pb-4 border-b">
              <Avatar className="h-10 w-10">
                <AvatarFallback className="bg-primary/10 text-primary">
                  {(news.profiles?.full_name || news.profiles?.username || "A")
                    .charAt(0)
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-medium text-foreground">
                  {news.profiles?.full_name || news.profiles?.username}
                </p>
                <p className="text-xs flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {formattedDate} ({relativeDate})
                </p>
              </div>
            </div>

            <div className="prose prose-sm max-w-none dark:prose-invert">
              <p className="whitespace-pre-wrap text-base leading-relaxed">{news.content}</p>
            </div>
          </div>

          {canEdit && (
            <div className="flex-shrink-0 pt-4 border-t mt-4 flex justify-end">
              <Button
                variant="outline"
                className="gap-2"
                onClick={() => {
                  setShowDialog(false);
                  setShowEditDialog(true);
                }}
              >
                <Pencil className="h-4 w-4" />
                Editar noticia
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <EditNewsDialog
        news={news}
        open={showEditDialog}
        onOpenChange={setShowEditDialog}
        onNewsUpdated={onNewsUpdated}
      />
    </>
  );
}

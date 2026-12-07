import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Newsletter, newsletterService } from "@/services/newsletterService";
import { useDebounceSubmit } from "@/hooks/useDebounceSubmit";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  MoreVertical,
  Send,
  Eye,
  Trash2,
  Mail,
  Users,
  BarChart3,
  Loader2,
  Calendar,
  TrendingUp,
} from "lucide-react";

interface NewsletterCardProps {
  newsletter: Newsletter;
  onRefresh: () => void;
}

export function NewsletterCard({ newsletter, onRefresh }: NewsletterCardProps) {
  const navigate = useNavigate();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showSendDialog, setShowSendDialog] = useState(false);

  const sendMutation = useMutation({
    mutationFn: () => newsletterService.sendNewsletter(newsletter.id),
    onSuccess: (data) => {
      toast.success(`Newsletter enviado: ${data.sent} destinatarios`);
      onRefresh();
    },
    onError: (error: any) => {
      toast.error(`Error al enviar: ${error.message}`);
    },
  });

  const { isSubmitting: isSending, submit: debouncedSend } = useDebounceSubmit({ delay: 2000 });

  const deleteMutation = useMutation({
    mutationFn: () => newsletterService.deleteNewsletter(newsletter.id),
    onSuccess: () => {
      toast.success("Newsletter eliminado");
      onRefresh();
    },
    onError: (error: any) => {
      toast.error(`Error al eliminar: ${error.message}`);
    },
  });

  const getStatusConfig = (status: Newsletter["status"]) => {
    const config = {
      draft: {
        label: "Borrador",
        className:
          "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-amber-200 dark:border-amber-800",
        gradient: "from-amber-400/20 to-orange-400/10",
      },
      scheduled: {
        label: "Programado",
        className:
          "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200 dark:border-blue-800",
        gradient: "from-blue-400/20 to-cyan-400/10",
      },
      sending: {
        label: "Enviando...",
        className:
          "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200 dark:border-orange-800",
        gradient: "from-orange-400/20 to-red-400/10",
      },
      sent: {
        label: "Enviado",
        className:
          "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
        gradient: "from-emerald-400/20 to-green-400/10",
      },
    };
    return config[status];
  };

  const statusConfig = getStatusConfig(newsletter.status);
  const openRate =
    newsletter.recipients_count > 0
      ? ((newsletter.open_count / newsletter.recipients_count) * 100).toFixed(1)
      : "0";

  return (
    <>
      <Card className="group hover:shadow-lg transition-shadow duration-300 overflow-hidden border-0 shadow-sm">
        {/* Status gradient bar */}
        <div className={`h-1.5 bg-gradient-to-r ${statusConfig.gradient}`} />

        <CardContent className="p-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-base truncate group-hover:text-primary transition-colors">
                {newsletter.title}
              </h3>
              <p className="text-sm text-muted-foreground truncate mt-0.5">{newsletter.subject}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onClick={() => navigate(`/helpdesk/newsletters/${newsletter.id}`)}
                >
                  <Eye className="h-4 w-4 mr-2" />
                  Ver detalles
                </DropdownMenuItem>
                {(newsletter.status === "draft" || newsletter.status === "scheduled") && (
                  <DropdownMenuItem onClick={() => setShowSendDialog(true)}>
                    <Send className="h-4 w-4 mr-2" />
                    Enviar ahora
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={() => setShowDeleteDialog(true)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Eliminar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Badges */}
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <Badge variant="outline" className={statusConfig.className}>
              {statusConfig.label}
            </Badge>
            {newsletter.ticket_categories && (
              <Badge variant="outline" className="gap-1.5 bg-background">
                <div
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: newsletter.ticket_categories.color }}
                />
                {newsletter.ticket_categories.name}
              </Badge>
            )}
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <div className="bg-muted/40 rounded-lg p-2 sm:p-3 text-center group/stat hover:bg-muted/60 transition-colors min-w-0">
              <div className="flex items-center justify-center mb-1">
                <Users className="h-4 w-4 text-blue-500" />
              </div>
              <p className="text-lg font-bold">{newsletter.recipients_count}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Enviados</p>
            </div>
            <div className="bg-muted/40 rounded-lg p-3 text-center group/stat hover:bg-muted/60 transition-colors">
              <div className="flex items-center justify-center mb-1">
                <Eye className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="text-lg font-bold">{newsletter.open_count}</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Aperturas</p>
            </div>
            <div className="bg-muted/40 rounded-lg p-3 text-center group/stat hover:bg-muted/60 transition-colors">
              <div className="flex items-center justify-center mb-1">
                <TrendingUp className="h-4 w-4 text-violet-500" />
              </div>
              <p className="text-lg font-bold">{openRate}%</p>
              <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Tasa</p>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between mt-4 pt-3 border-t">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {newsletter.status === "scheduled" && newsletter.scheduled_at ? (
                <span className="text-blue-600 dark:text-blue-400 font-medium">
                  Programado:{" "}
                  {format(new Date(newsletter.scheduled_at), "d MMM yyyy HH:mm", { locale: es })}
                </span>
              ) : newsletter.sent_at ? (
                format(new Date(newsletter.sent_at), "d MMM yyyy", { locale: es })
              ) : (
                format(new Date(newsletter.created_at), "d MMM yyyy", { locale: es })
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs"
              onClick={() => navigate(`/helpdesk/newsletters/${newsletter.id}`)}
            >
              Ver más
              <Eye className="h-3 w-3 ml-1" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Send Confirmation Dialog */}
      <AlertDialog open={showSendDialog} onOpenChange={setShowSendDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center">
              <Send className="h-7 w-7 text-primary" />
            </div>
            <AlertDialogTitle className="text-center">¿Enviar newsletter ahora?</AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              El newsletter <strong>"{newsletter.title}"</strong> será enviado a todos los
              destinatarios configurados. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                debouncedSend(async () => {
                  await sendMutation.mutateAsync();
                });
              }}
              disabled={isSending}
            >
              {isSending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Enviando...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Enviar
                </>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-destructive/10 flex items-center justify-center">
              <Trash2 className="h-7 w-7 text-destructive" />
            </div>
            <AlertDialogTitle className="text-center">¿Eliminar newsletter?</AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              Esta acción no se puede deshacer. Se eliminará el newsletter y todos sus datos
              asociados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteMutation.mutate()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4 mr-2" />
              )}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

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
  Users,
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
        className: "border-amber-500/20 bg-amber-500/10 text-amber-300",
      },
      scheduled: {
        label: "Programado",
        className: "border-indigo-500/20 bg-indigo-500/10 text-indigo-300",
      },
      sending: {
        label: "Enviando...",
        className: "border-orange-500/20 bg-orange-500/10 text-orange-300",
      },
      sent: {
        label: "Enviado",
        className: "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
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
      <Card className="group overflow-hidden rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none transition-colors hover:border-white/[0.12]">
        <CardContent className="p-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex-1 min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-100 transition-colors group-hover:text-indigo-300">
                {newsletter.title}
              </h3>
              <p className="mt-0.5 truncate text-xs text-slate-400">{newsletter.subject}</p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-slate-400 opacity-0 transition-opacity hover:bg-white/[0.06] hover:text-slate-200 focus-visible:ring-indigo-500/30 group-hover:opacity-100"
                >
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="ki-portal w-48 rounded-xl border border-white/10 bg-[#171C2A] text-slate-100"
              >
                <DropdownMenuItem
                  onClick={() => navigate(`/helpdesk/newsletters/${newsletter.id}`)}
                  className="focus:bg-white/[0.08] focus:text-slate-50"
                >
                  <Eye className="h-4 w-4 mr-2" />
                  Ver detalles
                </DropdownMenuItem>
                {(newsletter.status === "draft" || newsletter.status === "scheduled") && (
                  <DropdownMenuItem
                    onClick={() => setShowSendDialog(true)}
                    className="focus:bg-white/[0.08] focus:text-slate-50"
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Enviar ahora
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator className="bg-white/[0.06]" />
                <DropdownMenuItem
                  className="text-red-400 focus:bg-red-500/10 focus:text-red-300"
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
              <Badge
                variant="outline"
                className="gap-1.5 border-white/10 bg-white/[0.04] text-slate-300"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: newsletter.ticket_categories.color }}
                />
                {newsletter.ticket_categories.name}
              </Badge>
            )}
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <div className="min-w-0 rounded-lg border border-white/[0.06] bg-white/[0.03] p-2 text-center sm:p-3">
              <div className="mb-1 flex items-center justify-center">
                <Users className="h-4 w-4 text-slate-500" />
              </div>
              <p className="text-base font-semibold tabular-nums text-slate-50 sm:text-lg">
                {newsletter.recipients_count}
              </p>
              <p className="text-[10px] text-slate-400">Enviados</p>
            </div>
            <div className="min-w-0 rounded-lg border border-white/[0.06] bg-white/[0.03] p-2 text-center sm:p-3">
              <div className="mb-1 flex items-center justify-center">
                <Eye className="h-4 w-4 text-slate-500" />
              </div>
              <p className="text-base font-semibold tabular-nums text-slate-50 sm:text-lg">
                {newsletter.open_count}
              </p>
              <p className="text-[10px] text-slate-400">Aperturas</p>
            </div>
            <div className="min-w-0 rounded-lg border border-white/[0.06] bg-white/[0.03] p-2 text-center sm:p-3">
              <div className="mb-1 flex items-center justify-center">
                <TrendingUp className="h-4 w-4 text-slate-500" />
              </div>
              <p className="text-base font-semibold tabular-nums text-slate-50 sm:text-lg">
                {openRate}%
              </p>
              <p className="text-[10px] text-slate-400">Tasa</p>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              {newsletter.status === "scheduled" && newsletter.scheduled_at ? (
                <span className="font-medium text-indigo-300">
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
              className="h-7 px-2 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 focus-visible:ring-indigo-500/30"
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
        <AlertDialogContent className="rounded-2xl border border-white/[0.08] bg-[#131722] text-slate-100">
          <AlertDialogHeader>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-500/15">
              <Send className="h-7 w-7 text-indigo-300" />
            </div>
            <AlertDialogTitle className="text-center text-slate-100">
              ¿Enviar newsletter ahora?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-slate-400">
              El newsletter <strong className="text-slate-200">"{newsletter.title}"</strong> será
              enviado a todos los destinatarios configurados. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <AlertDialogCancel className="border-white/[0.08] bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-slate-100">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                debouncedSend(async () => {
                  await sendMutation.mutateAsync();
                });
              }}
              disabled={isSending}
              className="bg-indigo-600 text-white hover:bg-indigo-500 focus-visible:ring-indigo-500/30"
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
        <AlertDialogContent className="rounded-2xl border border-white/[0.08] bg-[#131722] text-slate-100">
          <AlertDialogHeader>
            <div className="mx-auto mb-4 h-14 w-14 rounded-full bg-destructive/10 flex items-center justify-center">
              <Trash2 className="h-7 w-7 text-destructive" />
            </div>
            <AlertDialogTitle className="text-center text-slate-100">
              ¿Eliminar newsletter?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-slate-400">
              Esta acción no se puede deshacer. Se eliminará el newsletter y todos sus datos
              asociados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <AlertDialogCancel className="border-white/[0.08] bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-slate-100">
              Cancelar
            </AlertDialogCancel>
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

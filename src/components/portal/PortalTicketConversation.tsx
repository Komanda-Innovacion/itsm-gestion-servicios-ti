import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import {
  Download,
  FileText,
  Loader2,
  MessageSquare,
  Paperclip,
  Send,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { ticketCommentService } from "@/services/ticketCommentService";
import { ticketAttachmentService } from "@/services/ticketAttachmentService";
import type { TicketAttachment, TicketComment } from "@/types/helpdesk";
import { formatBytes } from "@/utils/formatters";

interface PortalTicketConversationProps {
  ticketId: string;
  ticketStatus?: string;
}

function getDisplayName(comment: TicketComment, isMine: boolean): string {
  if (isMine) return "Tú";
  return comment.profiles?.full_name || comment.profiles?.username || "Equipo de soporte";
}

function getInitial(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N}]/gu, "");
  return (clean.charAt(0) || "?").toUpperCase();
}

export function PortalTicketConversation({
  ticketId,
  ticketStatus,
}: PortalTicketConversationProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [reply, setReply] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: comments = [], isLoading: commentsLoading } = useQuery({
    queryKey: ["ticket-comments", ticketId],
    queryFn: () => ticketCommentService.fetchTicketComments(ticketId),
    staleTime: 15 * 1000,
  });

  const { data: attachments = [] } = useQuery({
    queryKey: ["ticket-attachments", ticketId],
    queryFn: () => ticketAttachmentService.fetchTicketAttachments(ticketId),
    staleTime: 30 * 1000,
  });

  const visibleComments = useMemo(
    () => (comments ?? []).filter((comment) => !comment.is_internal),
    [comments],
  );

  const replyMutation = useMutation({
    mutationFn: async () => {
      const text = reply.trim();
      if (!text) throw new Error("Escribe una respuesta");

      const uploaded: { filename: string; url: string }[] = [];
      for (const file of files) {
        const attachment = await ticketAttachmentService.addAttachment(ticketId, file);
        if (!attachment) continue;
        let url = "";
        try {
          url = await ticketAttachmentService.resolveAttachmentUrl(attachment);
        } catch {
          url = "";
        }
        uploaded.push({ filename: attachment.file_name, url });
      }

      const result = (await ticketCommentService.addComment(
        ticketId,
        text,
        false,
        uploaded.length > 0 ? uploaded : undefined,
      )) as unknown as { reopened?: boolean };
      return result;
    },
    onSuccess: (result) => {
      setReply("");
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      toast.success(
        result?.reopened
          ? "Respuesta enviada. El ticket se reabrió automáticamente."
          : "Respuesta enviada",
      );
      void queryClient.invalidateQueries({ queryKey: ["ticket-comments", ticketId] });
      void queryClient.invalidateQueries({ queryKey: ["ticket-attachments", ticketId] });
      void queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId] });
      void queryClient.invalidateQueries({ queryKey: ["portal-ticket", ticketId] });
      void queryClient.invalidateQueries({ queryKey: ["portal-tickets"] });
      void queryClient.invalidateQueries({ queryKey: ["portal-last-comments"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "No se pudo enviar la respuesta");
    },
  });

  async function downloadAttachment(attachment: TicketAttachment) {
    try {
      await ticketAttachmentService.downloadAttachment(attachment);
    } catch {
      toast.error("No se pudo descargar el archivo");
    }
  }

  function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files;
    if (!selected) return;
    setFiles((current) => [...current, ...Array.from(selected)].slice(0, 5));
    event.target.value = "";
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-indigo-300" />
          <h2 className="text-sm font-semibold tracking-tight text-slate-100">Conversación</h2>
        </div>
        <span className="text-[11px] tabular-nums text-slate-500">
          {visibleComments.length} {visibleComments.length === 1 ? "mensaje" : "mensajes"}
        </span>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        {commentsLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl bg-white/[0.04]" />
            ))}
          </div>
        ) : visibleComments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.08] p-6 text-center text-xs text-slate-400">
            Aún no hay mensajes en esta solicitud. Puedes escribir una respuesta para iniciar la
            conversación.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleComments.map((comment) => {
              const isMine = Boolean(user?.id && comment.user_id === user.id);
              const displayName = getDisplayName(comment, isMine);
              const createdAt = comment.created_at ? new Date(comment.created_at) : null;
              return (
                <div key={comment.id} className="flex min-w-0 gap-3">
                  <Avatar className="mt-0.5 h-8 w-8 shrink-0 border border-white/[0.08]">
                    <AvatarFallback
                      className={cn(
                        "text-[11px] font-medium",
                        isMine
                          ? "bg-indigo-500/20 text-indigo-200"
                          : "bg-white/[0.06] text-slate-300",
                      )}
                    >
                      {getInitial(displayName)}
                    </AvatarFallback>
                  </Avatar>
                  <div
                    className={cn(
                      "min-w-0 flex-1 rounded-xl border p-3",
                      isMine
                        ? "border-indigo-500/20 bg-indigo-500/[0.06]"
                        : "border-white/[0.06] bg-white/[0.02]",
                    )}
                  >
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="text-xs font-medium text-slate-200">{displayName}</span>
                      {createdAt && (
                        <span
                          className="text-[11px] tabular-nums text-slate-500"
                          title={format(createdAt, "dd MMM yyyy, HH:mm", { locale: es })}
                        >
                          {formatDistanceToNow(createdAt, { addSuffix: true, locale: es })}
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-300 [overflow-wrap:anywhere]">
                      {comment.comment}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {attachments.length > 0 && (
          <div className="space-y-2 border-t border-white/[0.06] pt-4">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
              <Paperclip className="h-3 w-3" />
              Archivos adjuntos
            </p>
            <div className="space-y-1.5">
              {attachments.map((attachment) => (
                <div
                  key={attachment.id}
                  className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                >
                  <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-200">
                      {attachment.file_name}
                    </p>
                    <p className="text-[10px] tabular-nums text-slate-500">
                      {formatBytes(attachment.file_size)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 shrink-0 p-0 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
                    onClick={() => downloadAttachment(attachment)}
                    aria-label={`Descargar ${attachment.file_name}`}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3 border-t border-white/[0.06] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="portal-reply" className="text-xs font-medium text-slate-300">
            Responder
          </label>
          {ticketStatus === "cerrado" && (
            <span className="text-[11px] text-amber-300/90">
              Ticket cerrado: responder lo reabrirá si tiene 30 días o menos.
            </span>
          )}
        </div>
        <Textarea
          id="portal-reply"
          value={reply}
          onChange={(event) => setReply(event.target.value)}
          rows={3}
          placeholder="Escribe una respuesta para el equipo de TI…"
          className="min-h-[88px] resize-y border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
        />

        {files.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {files.map((file, index) => (
              <div
                key={`${file.name}-${index}`}
                className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1.5 text-xs text-slate-200"
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                <span className="max-w-[180px] truncate">{file.name}</span>
                <button
                  type="button"
                  className="text-slate-500 transition-colors hover:text-rose-400"
                  onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                  aria-label={`Quitar ${file.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 border-white/[0.08] bg-transparent text-xs text-slate-300 hover:bg-white/[0.06] hover:text-slate-100"
            onClick={() => fileInputRef.current?.click()}
            disabled={replyMutation.isPending}
          >
            <Paperclip className="h-3.5 w-3.5" />
            Adjuntar
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileSelect}
          />
          <Button
            type="button"
            size="sm"
            className="h-9 gap-2 bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
            onClick={() => replyMutation.mutate()}
            disabled={replyMutation.isPending || reply.trim().length === 0}
          >
            {replyMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            {replyMutation.isPending ? "Enviando…" : "Enviar respuesta"}
          </Button>
        </div>
      </div>
    </section>
  );
}

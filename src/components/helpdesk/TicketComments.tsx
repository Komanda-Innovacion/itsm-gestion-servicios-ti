import { useState, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ticketService } from "@/services/ticketService";
import { ticketAttachmentService } from "@/services/ticketAttachmentService";
import { ticketHistoryService } from "@/services/ticketHistoryService";
import { useAttachmentUrls } from "@/hooks/useAttachmentUrls";
import { TicketHtmlContent } from "./TicketHtmlContent";
import type { TicketAttachment } from "@/types/helpdesk";
import { nowUTC, formatInTimezone } from "@/config/timezone";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import {
  MessageSquare,
  Lock,
  Mail,
  Paperclip,
  X,
  FileIcon,
  Send,
  History,
  User,
  Tag,
  Flag,
  Building,
  Monitor,
  GitMerge,
  RotateCcw,
  Pencil,
  PlusCircle,
  Phone,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { PredefinedResponsesPopover } from "./PredefinedResponsesPopover";
import { TicketHistory, TicketHistoryAction, TicketComment } from "@/types/helpdesk";
import { cn } from "@/lib/utils";
import { prepareOptimistic, restoreQueries, updateListQueries } from "@/lib/optimisticUpdate";
import {
  isInboundEmailComment,
  parseInboundEmailComment,
  type ParsedInboundEmailComment,
} from "@/utils/inboundEmail";
import { repairBrokenSpanishEncoding } from "@/utils/repairSpanishEncoding";

const historyActionConfig: Record<TicketHistoryAction, { label: string; Icon: typeof Tag }> = {
  creado: { label: "Creado", Icon: PlusCircle },
  comentario: { label: "Comentario", Icon: MessageSquare },
  asignacion: { label: "Asignación", Icon: User },
  estatus: { label: "Estatus", Icon: History },
  categoria: { label: "Categoría", Icon: Tag },
  prioridad: { label: "Prioridad", Icon: Flag },
  cliente: { label: "Cliente", Icon: Building },
  activo: { label: "Equipo", Icon: Monitor },
  adjunto: { label: "Adjunto", Icon: Paperclip },
  fusion: { label: "Fusión", Icon: GitMerge },
  reapertura: { label: "Reapertura", Icon: RotateCcw },
  edicion: { label: "Edición", Icon: Pencil },
  atencion_telefonica: { label: "Llamada", Icon: Phone },
};

function formatEventDate(iso?: string): string {
  if (!iso) return "—";
  try {
    return formatInTimezone(iso, {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function esMetadataCorreo(meta: Record<string, unknown> | null | undefined): boolean {
  if (!meta) return false;
  const valores = [meta.canal, meta.origen, meta.origin, meta.source]
    .filter((valor): valor is string => typeof valor === "string")
    .map((valor) => valor.trim().toLowerCase());
  return valores.some(
    (valor) => valor === "email" || valor === "email-inbound" || valor === "imap",
  );
}

function EmailCommentBody({
  parsed,
  attachments,
  attachmentUrls,
}: {
  parsed: ParsedInboundEmailComment;
  attachments: TicketAttachment[];
  attachmentUrls: Record<string, string>;
}) {
  const [showQuoted, setShowQuoted] = useState(false);
  const replyText = repairBrokenSpanishEncoding(parsed.newReply || "");
  const quotedText = repairBrokenSpanishEncoding(parsed.quotedHistory || "");
  const replyHasHtmlImage = /<img\b/i.test(replyText);

  return (
    <div className="min-w-0 space-y-2">
      {replyText ? (
        replyHasHtmlImage ? (
          <TicketHtmlContent
            html={replyText}
            attachments={attachments}
            attachmentUrls={attachmentUrls}
            className="type-body max-w-full break-words [overflow-wrap:anywhere]"
          />
        ) : (
          <p className="type-body whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
            {replyText}
          </p>
        )
      ) : (
        <p className="text-xs text-slate-500">(Respuesta sin texto nuevo)</p>
      )}

      {quotedText && (
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={showQuoted}
            onClick={() => setShowQuoted((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
          >
            {showQuoted ? "··· Ocultar historial citado" : "··· Mostrar historial citado"}
          </button>
          {showQuoted && (
            <blockquote className="whitespace-pre-wrap break-words border-l-2 border-white/[0.08] pl-3 text-xs leading-relaxed text-slate-400 [overflow-wrap:anywhere]">
              {quotedText}
            </blockquote>
          )}
        </div>
      )}
    </div>
  );
}

interface TicketCommentsProps {
  ticketId: string;
  currentStatus?: string;
  ticket?: {
    ticket_number: string;
    title: string;
    helpdesk_clients?: {
      email: string;
      full_name: string;
    } | null;
    sender_email?: string | null;
    sender_name?: string | null;
    created_by?: string;
  };
}

export function TicketComments({ ticketId, currentStatus, ticket }: TicketCommentsProps) {
  const [newComment, setNewComment] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [closeOnComment, setCloseOnComment] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [filter, setFilter] = useState<"todos" | "comentarios" | "movimientos">("comentarios");
  const { data: comments, refetch } = useQuery({
    queryKey: ["ticket-comments", ticketId],
    queryFn: () => ticketService.fetchTicketComments(ticketId),
  });

  const { data: commentAttachments = [] } = useQuery({
    queryKey: ["ticket-attachments", ticketId],
    queryFn: () => ticketService.fetchTicketAttachments(ticketId),
  });
  const { urls: commentAttachmentUrls } = useAttachmentUrls(commentAttachments);

  const { data: history, refetch: refetchHistory } = useQuery({
    queryKey: ["ticket-history", ticketId],
    queryFn: () => ticketHistoryService.fetchHistory(ticketId),
  });

  // IDs de responsables referenciados por eventos de asignación.
  // valor_anterior/valor_nuevo guardan UUIDs; se resuelven a nombre en render
  // para que filas históricas con id en crudo muestren el nombre.
  const assigneeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const h of history ?? []) {
      if (h.accion !== "asignacion") continue;
      if (h.valor_anterior) ids.add(h.valor_anterior);
      if (h.valor_nuevo) ids.add(h.valor_nuevo);
    }
    return [...ids].sort();
  }, [history]);

  const { data: assigneeNames } = useQuery({
    queryKey: ["ticket-history-names", ticketId, assigneeIds],
    queryFn: () => ticketHistoryService.fetchAssigneeNames(assigneeIds),
    enabled: assigneeIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  const commentHistoryMeta = useMemo(() => {
    const map = new Map<string, Record<string, unknown>>();
    for (const h of history ?? []) {
      if (h.accion !== "comentario" || !h.comment_id) continue;
      const meta = h.metadata && typeof h.metadata === "object" ? h.metadata : null;
      if (esMetadataCorreo(meta)) map.set(h.comment_id, meta as Record<string, unknown>);
    }
    return map;
  }, [history]);

  const feed = useMemo(() => {
    const commentItems = (comments ?? []).map((c) => ({
      kind: "comment" as const,
      date: c.created_at ?? "",
      comment: c,
    }));
    // Los eventos de comentario ya están representados por el comentario real:
    // se ocultan de la lista de movimientos para no duplicar.
    const eventItems = (history ?? [])
      .filter((h: TicketHistory) => h.accion !== "comentario")
      .map((h) => ({ kind: "event" as const, date: h.created_at ?? "", event: h }));
    const all = [...commentItems, ...eventItems].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
    if (filter === "comentarios") return all.filter((i) => i.kind === "comment");
    if (filter === "movimientos") return all.filter((i) => i.kind === "event");
    return all;
  }, [comments, history, filter]);

  const addCommentMutation = useMutation({
    mutationFn: async ({ text, internal }: { text: string; internal: boolean }) => {
      // Upload attachments first and collect their URLs
      const uploadedAttachments: { filename: string; url: string }[] = [];
      for (const file of selectedFiles) {
        const attachment = await ticketService.addAttachment(ticketId, file);
        if (attachment) {
          const url = await ticketAttachmentService.resolveAttachmentUrl(attachment);
          uploadedAttachments.push({
            filename: attachment.file_name,
            url: url,
          });
        }
      }

      // Add comment with attachments info for notifications
      // addComment auto-reabre (cerrado → abierto) si es comentario NO interno
      // en ticket cerrado hace ≤30 días; retorna { ..., reopened }.
      const result = (await ticketService.addComment(
        ticketId,
        text,
        internal,
        uploadedAttachments.length > 0 ? uploadedAttachments : undefined,
      )) as unknown as { reopened?: boolean };
      const wasReopened = Boolean(result?.reopened);

      // Close ticket if checkbox is checked
      if (closeOnComment && currentStatus !== "cerrado") {
        await ticketService.updateTicket(
          ticketId,
          {
            status: "cerrado",
            closed_at: nowUTC(),
          },
          false,
          {
            closingComment: text,
            attachments: uploadedAttachments.length > 0 ? uploadedAttachments : undefined,
          },
        ); // Don't auto-assign on close
      }

      return {
        wasReopened,
        closedTicket: closeOnComment && currentStatus !== "cerrado",
        wasClosed: currentStatus === "cerrado",
        wasInternal: internal,
      };
    },
    onMutate: async ({ text, internal }) => {
      const snapshot = await prepareOptimistic(queryClient, ["ticket-comments", ticketId]);
      const tempId = `optimistic-${Date.now()}`;

      updateListQueries<TicketComment>(queryClient, ["ticket-comments", ticketId], (items) => [
        ...items,
        {
          id: tempId,
          ticket_id: ticketId,
          comment: text,
          is_internal: internal,
          created_at: nowUTC(),
          profiles: { full_name: "Tú" },
        },
      ]);

      return { snapshot, tempId };
    },
    onError: (error: any, _variables, context) => {
      if (context?.snapshot) restoreQueries(queryClient, context.snapshot);
      toast.error("Error al agregar el comentario");
    },
    onSuccess: (result, _variables, context) => {
      if (context?.tempId) {
        updateListQueries<TicketComment>(queryClient, ["ticket-comments", ticketId], (items) =>
          items.filter((comment) => comment.id !== context.tempId),
        );
      }
      if (result?.closedTicket) {
        toast.success("Comentario agregado y ticket cerrado");
      } else if (result?.wasReopened) {
        toast.success("Comentario agregado y ticket reabierto");
      } else if (result?.wasClosed && !result?.wasInternal) {
        toast.success("Comentario agregado (el ticket sigue cerrado por antigüedad >30 días)");
      } else {
        toast.success("Comentario agregado");
      }
      setNewComment("");
      setIsInternal(false);
      setCloseOnComment(false);
      setSelectedFiles([]);

      // If ticket was closed, navigate to tickets list
      if (closeOnComment) {
        queryClient.invalidateQueries({ queryKey: ["tickets"] });
        queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId] });
        navigate("/helpdesk/tickets");
      } else {
        refetch();
        refetchHistory();
        // Invalidate ticket and attachments queries
        queryClient.invalidateQueries({ queryKey: ["ticket", ticketId] });
        queryClient.invalidateQueries({ queryKey: ["ticket-attachments", ticketId] });
        queryClient.invalidateQueries({ queryKey: ["ticket-history", ticketId] });
      }
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      setSelectedFiles((prev) => [...prev, ...Array.from(files)]);
    }
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <Card className="border border-white/[0.08] bg-[#131722] text-slate-100 shadow-none">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-100">
          <MessageSquare className="h-5 w-5" />
          Actividad
          <span className="text-sm font-normal text-muted-foreground">
            (
            {(comments?.length ?? 0) +
              (history?.filter((h) => h.accion !== "comentario").length ?? 0)}
            )
          </span>
        </CardTitle>
        <div className="flex flex-wrap gap-2 pt-2">
          {(
            [
              { value: "todos", label: "Todo" },
              { value: "comentarios", label: "Comentarios" },
              { value: "movimientos", label: "Movimientos" },
            ] as const
          ).map((opt) => (
            <Button
              key={opt.value}
              variant={filter === opt.value ? "secondary" : "ghost"}
              size="sm"
              className={cn(
                "h-8 text-xs",
                filter === opt.value
                  ? "bg-white/[0.08] text-slate-50 hover:bg-white/[0.1]"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200",
              )}
              onClick={() => setFilter(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-4 min-w-0">
        <div className="space-y-4 min-w-0">
          {feed.length === 0 && (
            <p className="py-4 text-center text-xs text-slate-500">
              Sin actividad registrada aún.
            </p>
          )}
          {feed.map((item) => {
            if (item.kind === "comment") {
              const comment = item.comment;
              const metaDirecta =
                comment.metadata && typeof comment.metadata === "object"
                  ? (comment.metadata as Record<string, unknown>)
                  : null;
              const emailMeta = esMetadataCorreo(metaDirecta)
                ? metaDirecta
                : commentHistoryMeta.get(comment.id) ?? null;
              const isEmailComment =
                Boolean(emailMeta) || isInboundEmailComment(comment.comment);
              const parsedEmail = isEmailComment
                ? parseInboundEmailComment(comment.comment)
                : null;
              const senderEmail =
                typeof emailMeta?.sender_email === "string" && emailMeta.sender_email.trim()
                  ? emailMeta.sender_email.trim()
                  : parsedEmail?.senderEmail ||
                    (emailMeta && typeof emailMeta.actor_nombre === "string"
                      ? emailMeta.actor_nombre
                      : null);
              const quotedHistory =
                typeof emailMeta?.quoted_text === "string" && emailMeta.quoted_text.trim()
                  ? emailMeta.quoted_text
                  : parsedEmail?.quotedHistory || "";
              const emailBody = parsedEmail
                ? {
                    ...parsedEmail,
                    newReply: parsedEmail.newReply || comment.comment,
                    quotedHistory,
                  }
                : null;
              const displayName =
                comment.profiles?.full_name ||
                comment.profiles?.username ||
                senderEmail ||
                "Correo entrante";
              const avatarFallback =
                (displayName || "?").replace(/[^\p{L}\p{N}]/gu, "").charAt(0).toUpperCase() || "?";
              const commentText = repairBrokenSpanishEncoding(comment.comment);
              return (
                <div
                  key={`c-${comment.id}`}
                  className="flex min-w-0 gap-3 overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.02] p-3"
                >
                  <Avatar className="shrink-0">
                    <AvatarImage src={comment.profiles?.avatar_url} />
                    <AvatarFallback>{avatarFallback}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="font-medium text-sm break-words">{displayName}</span>
                        {isEmailComment && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-slate-400">
                            <Mail className="h-3 w-3" />
                            Vía correo
                          </span>
                        )}
                        {comment.is_internal && (
                          <Badge variant="outline" className="text-xs">
                            <Lock className="h-3 w-3 mr-1" />
                            Interno
                          </Badge>
                        )}
                      </div>
                      <span
                        className="text-xs text-muted-foreground shrink-0"
                        title={formatEventDate(comment.created_at)}
                      >
                        {comment.created_at &&
                          formatDistanceToNow(new Date(comment.created_at), {
                            addSuffix: true,
                            locale: es,
                          })}
                        <span className="hidden sm:inline">
                          {" · "}
                          {formatEventDate(comment.created_at)}
                        </span>
                      </span>
                    </div>
                    {emailBody ? (
                      <EmailCommentBody
                        parsed={emailBody}
                        attachments={commentAttachments}
                        attachmentUrls={commentAttachmentUrls}
                      />
                    ) : /<img\b/i.test(commentText) ? (
                      <TicketHtmlContent
                        html={commentText}
                        attachments={commentAttachments}
                        attachmentUrls={commentAttachmentUrls}
                        className="type-body max-w-full break-words [overflow-wrap:anywhere]"
                      />
                    ) : (
                      <p className="type-body whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                        {commentText}
                      </p>
                    )}
                  </div>
                </div>
              );
            }
            const h = item.event;
            const config = historyActionConfig[h.accion] ?? historyActionConfig.edicion;
            const { Icon } = config;
            const actor =
              h.profiles?.full_name ||
              h.profiles?.username ||
              h.actor_nombre ||
              (h.actor_tipo === "email" ? "Correo entrante" : "Sistema");
            // Los eventos de asignación guardan UUIDs en valor_anterior/valor_nuevo.
            // Se reconstruye el texto con nombres resueltos para no mostrar el id,
            // incluyendo filas históricas cuyo `detalle` persistido trae el id en crudo.
            let detalle = h.detalle;
            if (h.accion === "asignacion" && (h.valor_anterior || h.valor_nuevo)) {
              const prevName = h.valor_anterior
                ? (assigneeNames?.[h.valor_anterior] ?? "Usuario")
                : "Sin asignar";
              const newName = h.valor_nuevo
                ? (assigneeNames?.[h.valor_nuevo] ?? "Usuario")
                : "Sin asignar";
              detalle = h.valor_nuevo
                ? `Asignado a ${newName} (antes: ${prevName})`
                : `Ticket desasignado (antes: ${prevName})`;
            }
            return (
              <div
                key={`h-${h.id}`}
                className="flex min-w-0 gap-3 overflow-hidden rounded-lg border border-white/[0.06] bg-white/[0.02] p-3"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.05]">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Badge variant="secondary" className={cn("text-xs")}>
                        {config.label}
                      </Badge>
                      <span className="font-medium text-sm break-words">{actor}</span>
                      {h.actor_tipo !== "usuario" && (
                        <Badge variant="outline" className="text-xs">
                          {h.actor_tipo === "email" ? "Email" : "Sistema"}
                        </Badge>
                      )}
                    </div>
                    <span
                      className="text-xs text-muted-foreground shrink-0"
                      title={formatEventDate(h.created_at)}
                    >
                      {h.created_at &&
                        formatDistanceToNow(new Date(h.created_at), {
                          addSuffix: true,
                          locale: es,
                        })}
                      <span className="hidden sm:inline">
                        {" · "}
                        {formatEventDate(h.created_at)}
                      </span>
                    </span>
                  </div>
                  {detalle && (
                    <p className="type-body whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-foreground/90">
                      {detalle}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-3 border-t border-white/[0.06] pt-4">
          <Textarea
            placeholder="Agregar un comentario..."
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            rows={3}
            className="border-white/[0.08] bg-white/[0.03] text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500/40 focus-visible:ring-indigo-500/60 focus-visible:ring-offset-[#131722]"
          />

          {/* Selected files preview */}
          {selectedFiles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selectedFiles.map((file, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 rounded-md border border-white/[0.06] bg-white/[0.04] px-3 py-1.5 text-sm text-slate-200"
                >
                  <FileIcon className="h-4 w-4 text-muted-foreground" />
                  <span className="max-w-[150px] truncate">{file.name}</span>
                  <span className="text-muted-foreground text-xs">
                    ({formatFileSize(file.size)})
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    className="text-slate-500 hover:text-red-400"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Actions row */}
          <div className="flex items-center justify-between gap-2 pt-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
              {/* Internal comment checkbox */}
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="internal"
                  checked={isInternal}
                  onCheckedChange={(checked) => setIsInternal(checked as boolean)}
                />
                <Label htmlFor="internal" className="text-sm font-normal cursor-pointer">
                  Interno
                </Label>
              </div>

              {/* Close ticket checkbox */}
              {currentStatus !== "cerrado" && (
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="closeTicket"
                    checked={closeOnComment}
                    onCheckedChange={(checked) => setCloseOnComment(checked as boolean)}
                  />
                  <Label htmlFor="closeTicket" className="text-sm font-normal cursor-pointer">
                    Cerrar ticket
                  </Label>
                </div>
              )}

              {/* Predefined responses button */}
              <PredefinedResponsesPopover
                onSelectResponse={(content) =>
                  setNewComment((prev) => (prev ? `${prev}\n${content}` : content))
                }
              />

              {/* Attach file button */}
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Paperclip className="h-5 w-5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Adjuntar archivos</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                onChange={handleFileSelect}
                className="hidden"
                id="file-upload"
              />
            </div>

            {/* Send button */}
            <Button
              onClick={() =>
                addCommentMutation.mutate({ text: newComment, internal: isInternal })
              }
              disabled={!newComment.trim() || addCommentMutation.isPending}
              size="sm"
              className="h-8 shrink-0 bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Send className="h-4 w-4 mr-2" />
              {addCommentMutation.isPending ? "Enviando..." : "Enviar"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatInTimezone } from "@/config/timezone";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AttendeesList } from "./AttendeesList";
import { ActionItemsTable } from "./ActionItemsTable";
import {
  Edit,
  Calendar,
  MapPin,
  Link as LinkIcon,
  Clock,
  ArrowLeft,
  Printer,
  Send,
  Handshake,
  Trash2,
  Loader2,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { MeetingMinute, MeetingAttendee, ActionItemStatus } from "@/types/meetings";
import type { Acuerdo } from "@/types/acuerdos";
import { ACUERDO_ESTADO_CONFIG, ACUERDO_PRIORIDAD_CONFIG } from "@/types/acuerdos";
import { SendEmailDialog } from "./SendEmailDialog";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BUTTON_GHOST,
  GESTION_BUTTON_OUTLINE,
  GESTION_BUTTON_PRIMARY,
  GESTION_CARD,
  GESTION_PANEL,
  GESTION_SURFACE,
} from "@/components/gestion/gestionStyles";

interface MeetingDetailViewProps {
  meeting: MeetingMinute;
  onSendEmail?: (selectedAttendees: MeetingAttendee[]) => void;
  onDelete?: () => void;
  onStatusChange?: (itemId: string, newStatus: ActionItemStatus) => void;
  isAdmin?: boolean;
  isDeleting?: boolean;
  isSendingEmail?: boolean;
  acuerdosVinculados?: Acuerdo[];
  isSyncing?: boolean;
  onSyncToAcuerdos?: () => void;
}

const statusBadge = {
  borrador: { label: "Borrador", className: GESTION_BADGE_NEUTRAL },
  publicada: { label: "Publicada", className: GESTION_BADGE_INFO },
  firmada: { label: "Firmada", className: GESTION_BADGE_SUCCESS },
};

const CARD_HEADER = "flex items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3";
const CARD_TITLE = "text-sm font-semibold tracking-tight text-slate-100";

export function MeetingDetailView({
  meeting,
  onSendEmail,
  onDelete,
  onStatusChange,
  isAdmin,
  isDeleting,
  isSendingEmail,
  acuerdosVinculados,
  isSyncing,
  onSyncToAcuerdos,
}: MeetingDetailViewProps) {
  const navigate = useNavigate();
  const printRef = useRef<HTMLDivElement>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [sendDialogOpen, setSendDialogOpen] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const status = statusBadge[meeting.status] || statusBadge.borrador;

  return (
    <div ref={printRef} className={cn(GESTION_SURFACE, "space-y-4")}>
      <div className="flex flex-col gap-3 print:hidden lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Volver a minutas"
            onClick={() => navigate("/gestion/minutas")}
            className={cn(GESTION_BUTTON_GHOST, "h-8 w-8 shrink-0")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight text-slate-50">
                {meeting.title}
              </h1>
              <Badge
                variant="outline"
                className={cn("h-5 px-2 text-[10px] font-medium", status.className)}
              >
                {status.label}
              </Badge>
            </div>
            {meeting.series && (
              <p className="mt-0.5 text-xs text-slate-400">
                Serie: {meeting.series.name}
                {meeting.series.frequency && ` · ${meeting.series.frequency}`}
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrint}
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </Button>
          {onSendEmail && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSendDialogOpen(true)}
              className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
            >
              <Send className="h-3.5 w-3.5" /> Enviar
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigate("/gestion/acuerdos/nuevo", {
                state: {
                  origen: "minuta",
                  origen_id: meeting.id,
                  titulo_sugerido: `Acuerdos de: ${meeting.title}`,
                },
              })
            }
            className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
          >
            <Handshake className="h-3.5 w-3.5" /> Crear Acuerdo
          </Button>
          <Button
            size="sm"
            onClick={() => navigate(`/gestion/minutas/${meeting.id}/editar`)}
            className={cn(GESTION_BUTTON_PRIMARY, "gap-1.5")}
          >
            <Edit className="h-3.5 w-3.5" /> Editar
          </Button>
          {isAdmin && onDelete && (
            <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 border-rose-500/20 bg-transparent text-rose-300 hover:bg-rose-500/10 hover:text-rose-200"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Eliminar
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="border border-white/[0.08] bg-[#131722] text-slate-100 sm:rounded-2xl">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-slate-100">¿Eliminar minuta?</AlertDialogTitle>
                  <AlertDialogDescription className="text-slate-400">
                    Esta acción no se puede deshacer. Se eliminará la minuta &quot;{meeting.title}
                    &quot; junto con todos sus datos asociados.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel
                    disabled={isDeleting}
                    className={cn(GESTION_BUTTON_OUTLINE, "sm:mt-0")}
                  >
                    Cancelar
                  </AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(e) => {
                      e.preventDefault();
                      onDelete();
                    }}
                    disabled={isDeleting}
                    className="bg-rose-600 text-white hover:bg-rose-500"
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 className="mr-1 h-4 w-4 animate-spin" /> Eliminando...
                      </>
                    ) : (
                      "Eliminar"
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      <div className={cn(GESTION_CARD, "grid gap-4 p-4 sm:grid-cols-3")}>
        <div className="flex items-center gap-2.5 text-sm">
          <Calendar className="h-4 w-4 shrink-0 text-slate-500" />
          <div>
            <p className="font-medium text-slate-200 tabular-nums">
              {formatInTimezone(meeting.date, { dateStyle: "long", timeStyle: "short" })}
            </p>
            {meeting.end_time && (
              <p className="text-xs text-slate-400 tabular-nums">
                Hasta {formatInTimezone(meeting.end_time, { timeStyle: "short" })}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5 text-sm text-slate-300">
          <MapPin className="h-4 w-4 shrink-0 text-slate-500" />
          <span className="truncate">{meeting.location || "No especificado"}</span>
        </div>
        <div className="flex items-center gap-2.5 text-sm">
          <LinkIcon className="h-4 w-4 shrink-0 text-slate-500" />
          {meeting.meeting_url ? (
            <a
              href={meeting.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
              className="truncate text-indigo-400 hover:text-indigo-300 hover:underline"
            >
              {meeting.meeting_url}
            </a>
          ) : (
            <span className="text-slate-500">Sin enlace</span>
          )}
        </div>
      </div>

      <div className={GESTION_CARD}>
        <div className={CARD_HEADER}>
          <h2 className={CARD_TITLE}>Asistencia</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {meeting.attendees?.length ?? 0} participantes
          </span>
        </div>
        <div className="p-4">
          {meeting.attendees && meeting.attendees.length > 0 ? (
            <AttendeesList attendees={meeting.attendees} />
          ) : (
            <p className="text-xs text-slate-400">Sin asistentes registrados</p>
          )}
        </div>
      </div>

      {meeting.agenda_items && meeting.agenda_items.length > 0 && (
        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Agenda</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {meeting.agenda_items.length} temas
            </span>
          </div>
          <div className="p-4">
            <ol className="space-y-3">
              {meeting.agenda_items.map((item, i) => (
                <li key={item.id} className="flex gap-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-indigo-500/20 bg-indigo-500/10 text-[10px] font-medium text-indigo-300 tabular-nums">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-200">{item.title}</p>
                    {item.description && (
                      <p className="mt-0.5 text-xs text-slate-400">{item.description}</p>
                    )}
                    {item.duration_minutes && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                        <Clock className="h-3 w-3" /> {item.duration_minutes} min
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {(meeting.summary || meeting.decisions) && (
        <div className="grid gap-4 md:grid-cols-2">
          {meeting.summary && (
            <div className={GESTION_CARD}>
              <div className={CARD_HEADER}>
                <h2 className={CARD_TITLE}>Resumen de la discusión</h2>
              </div>
              <div className="p-4">
                <div
                  className="prose prose-sm prose-invert max-w-none text-slate-300"
                  dangerouslySetInnerHTML={{ __html: meeting.summary }}
                />
              </div>
            </div>
          )}
          {meeting.decisions && (
            <div className={GESTION_CARD}>
              <div className={CARD_HEADER}>
                <h2 className={CARD_TITLE}>Decisiones tomadas</h2>
              </div>
              <div className="p-4">
                <div
                  className="prose prose-sm prose-invert max-w-none text-slate-300"
                  dangerouslySetInnerHTML={{ __html: meeting.decisions }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {meeting.action_items && meeting.action_items.length > 0 && (
        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Plan de acción</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {meeting.action_items.filter((a) => a.status === "completada").length}/
              {meeting.action_items.length} completadas
            </span>
          </div>
          <div className="p-2 sm:p-3">
            <ActionItemsTable
              items={meeting.action_items}
              onStatusChange={onStatusChange}
              isAdmin={isAdmin}
            />
          </div>
        </div>
      )}

      {acuerdosVinculados && acuerdosVinculados.length > 0 && (
        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={cn(CARD_TITLE, "flex items-center gap-2")}>
              <Handshake className="h-4 w-4 text-indigo-400" />
              Acuerdos generados
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {acuerdosVinculados.length}
            </span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {acuerdosVinculados.map((acuerdo) => {
              const estCfg = ACUERDO_ESTADO_CONFIG[acuerdo.estado] || {
                label: acuerdo.estado,
                variant: "secondary" as const,
              };
              const prioCfg = ACUERDO_PRIORIDAD_CONFIG[acuerdo.prioridad] || {
                label: acuerdo.prioridad,
                variant: "secondary" as const,
              };
              return (
                <div
                  key={acuerdo.id}
                  role="button"
                  tabIndex={0}
                  className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-white/[0.03]"
                  onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") navigate(`/gestion/acuerdos/${acuerdo.id}`);
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-200">{acuerdo.titulo}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {acuerdo.responsable?.full_name || "Sin responsable"} · {acuerdo.folio}
                    </p>
                  </div>
                  <div className="ml-2 flex shrink-0 items-center gap-2">
                    <Badge
                      variant="outline"
                      className="h-5 border-white/10 bg-white/[0.06] px-2 text-[10px] text-slate-300"
                    >
                      {prioCfg.label}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="h-5 border-indigo-500/20 bg-indigo-500/10 px-2 text-[10px] text-indigo-300"
                    >
                      {estCfg.label}
                    </Badge>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {acuerdosVinculados &&
        acuerdosVinculados.length === 0 &&
        meeting.action_items &&
        meeting.action_items.length > 0 && (
          <div className={cn(GESTION_PANEL, "flex flex-wrap items-center justify-between gap-3 p-3.5")}>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Handshake className="h-4 w-4 text-slate-500" />
              <span>Los elementos del plan de acción aún no se sincronizan con Acuerdos</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onSyncToAcuerdos}
              disabled={isSyncing}
              className={cn(GESTION_BUTTON_OUTLINE, "gap-1.5")}
            >
              {isSyncing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Sincronizando...
                </>
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" /> Sincronizar ahora
                </>
              )}
            </Button>
          </div>
        )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className={cn(GESTION_CARD, "p-4")}>
          <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Próxima reunión
          </h3>
          {meeting.next_meeting_date ? (
            <p className="mt-1.5 text-sm text-slate-200 tabular-nums">
              {formatInTimezone(meeting.next_meeting_date, {
                dateStyle: "long",
                timeStyle: "short",
              })}
            </p>
          ) : (
            <p className="mt-1.5 text-sm text-slate-500">No definida</p>
          )}
          {meeting.next_meeting_notes && (
            <p className="mt-1 text-xs text-slate-400">{meeting.next_meeting_notes}</p>
          )}
        </div>
        <div className={cn(GESTION_CARD, "p-4")}>
          <h3 className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Firma / validación
          </h3>
          {meeting.signer ? (
            <p className="mt-1.5 text-sm text-slate-200">{meeting.signer.full_name}</p>
          ) : meeting.signed_by ? (
            <p className="mt-1.5 text-sm text-slate-400">Pendiente de firma</p>
          ) : (
            <p className="mt-1.5 text-sm text-slate-500">No definido</p>
          )}
          <p className="mt-2 text-[11px] text-slate-500">
            Redactada por: {meeting.creator?.full_name || "—"}
          </p>
        </div>
      </div>

      {meeting.notes && (
        <div className={GESTION_CARD}>
          <div className={CARD_HEADER}>
            <h2 className={CARD_TITLE}>Notas adicionales</h2>
          </div>
          <div className="p-4">
            <p className="whitespace-pre-wrap text-sm text-slate-300">{meeting.notes}</p>
          </div>
        </div>
      )}

      <style>{`
        @media print {
          .print\\:hidden { display: none !important; }
          body { font-size: 11pt; line-height: 1.5; color: #000; }
          @page { margin: 1.5cm; }
          h1 { font-size: 18pt; margin-bottom: 4pt; }
          h2 { font-size: 14pt; margin-top: 16pt; margin-bottom: 8pt; }
          h3 { font-size: 12pt; margin-top: 12pt; margin-bottom: 6pt; }
          p { margin-bottom: 4pt; }
          .prose { max-width: none; }
          .prose img { max-width: 100%; }
          a { color: #000; text-decoration: underline; }
        }
        @media print {
          @page { size: A4; }
        }
      `}</style>

      <SendEmailDialog
        attendees={meeting.attendees || []}
        open={sendDialogOpen}
        onOpenChange={setSendDialogOpen}
        onSend={(selected) => {
          onSendEmail?.(selected);
          setSendDialogOpen(false);
        }}
        isSending={isSendingEmail || false}
      />
    </div>
  );
}

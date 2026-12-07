import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatInTimezone } from "@/config/timezone";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { AttendeesList } from "./AttendeesList";
import { ActionItemsTable } from "./ActionItemsTable";
import {
  Edit,
  Calendar,
  MapPin,
  Link as LinkIcon,
  Clock,
  ArrowLeft,
  FileText,
  Printer,
  Send,
  Handshake,
  Trash2,
  Loader2,
  RefreshCw,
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
  borrador: { label: "Borrador", variant: "secondary" as const },
  publicada: { label: "Publicada", variant: "default" as const },
  firmada: { label: "Firmada", variant: "outline" as const },
};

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

  const meetingTitle = meeting.title || "Minuta";

  return (
    <div ref={printRef} className="space-y-6">
      {/* Header actions */}
      <div className="flex items-center justify-between print:hidden">
        <Button variant="ghost" onClick={() => navigate("/gestion/minutas")}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Volver
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="h-4 w-4 mr-1" /> Exportar PDF
          </Button>
          {onSendEmail && (
            <Button variant="outline" size="sm" onClick={() => setSendDialogOpen(true)}>
              <Send className="h-4 w-4 mr-1" /> Enviar por correo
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
          >
            <Handshake className="h-4 w-4 mr-1" /> Crear Acuerdo
          </Button>
          <Button size="sm" onClick={() => navigate(`/gestion/minutas/${meeting.id}/editar`)}>
            <Edit className="h-4 w-4 mr-1" /> Editar
          </Button>
          {isAdmin && onDelete && (
            <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <AlertDialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="border-destructive text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-4 w-4 mr-1" /> Eliminar
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar minuta?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Esta acción no se puede deshacer. Se eliminará la minuta &quot;{meeting.title}
                    &quot; junto con todos sus datos asociados.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={(e) => {
                      e.preventDefault();
                      onDelete();
                    }}
                    disabled={isDeleting}
                    className="bg-destructive hover:bg-destructive/90"
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-1 animate-spin" /> Eliminando...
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

      {/* Title and status */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">{meeting.title}</h1>
          {meeting.series && (
            <p className="text-sm text-muted-foreground mt-1">
              Serie: {meeting.series.name}
              {meeting.series.frequency && ` (${meeting.series.frequency})`}
            </p>
          )}
        </div>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>

      {/* Meeting info grid */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="flex items-center gap-2 text-sm">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <div>
            <p className="font-medium">
              {formatInTimezone(meeting.date, { dateStyle: "long", timeStyle: "short" })}
            </p>
            {meeting.end_time && (
              <p className="text-muted-foreground">
                Hasta {formatInTimezone(meeting.end_time, { timeStyle: "short" })}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <MapPin className="h-4 w-4 text-muted-foreground" />
          <span>{meeting.location || "No especificado"}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <LinkIcon className="h-4 w-4 text-muted-foreground" />
          {meeting.meeting_url ? (
            <a
              href={meeting.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline truncate"
            >
              {meeting.meeting_url}
            </a>
          ) : (
            <span className="text-muted-foreground">Sin enlace</span>
          )}
        </div>
      </div>

      <Separator />

      {/* Attendees */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Asistencia</CardTitle>
        </CardHeader>
        <CardContent>
          {meeting.attendees && meeting.attendees.length > 0 ? (
            <AttendeesList attendees={meeting.attendees} />
          ) : (
            <p className="text-sm text-muted-foreground">Sin asistentes registrados</p>
          )}
        </CardContent>
      </Card>

      {/* Agenda items */}
      {meeting.agenda_items && meeting.agenda_items.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Agenda</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="space-y-2">
              {meeting.agenda_items.map((item, i) => (
                <li key={item.id} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-medium">{item.title}</p>
                    {item.description && (
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                    )}
                    {item.duration_minutes && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <Clock className="h-3 w-3" /> {item.duration_minutes} min
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      {/* Summary and decisions */}
      {(meeting.summary || meeting.decisions) && (
        <div className="grid gap-6 md:grid-cols-2">
          {meeting.summary && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Resumen de la discusión</CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  className="prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{ __html: meeting.summary }}
                />
              </CardContent>
            </Card>
          )}
          {meeting.decisions && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Decisiones tomadas</CardTitle>
              </CardHeader>
              <CardContent>
                <div
                  className="prose prose-sm max-w-none"
                  dangerouslySetInnerHTML={{ __html: meeting.decisions }}
                />
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Action items */}
      {meeting.action_items && meeting.action_items.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Plan de acción</CardTitle>
          </CardHeader>
          <CardContent>
            <ActionItemsTable
              items={meeting.action_items}
              onStatusChange={onStatusChange}
              isAdmin={isAdmin}
            />
          </CardContent>
        </Card>
      )}

      {/* Acuerdos vinculados */}
      {acuerdosVinculados && acuerdosVinculados.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Handshake className="h-5 w-5" />
              Acuerdos generados ({acuerdosVinculados.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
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
                    className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 cursor-pointer transition-colors"
                    onClick={() => navigate(`/gestion/acuerdos/${acuerdo.id}`)}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{acuerdo.titulo}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {acuerdo.responsable?.full_name || "Sin responsable"} — {acuerdo.folio}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 ml-4 shrink-0">
                      <Badge variant={prioCfg.variant as any} className="text-[10px]">
                        {prioCfg.label}
                      </Badge>
                      <Badge variant={estCfg.variant as any} className="text-[10px]">
                        {estCfg.label}
                      </Badge>
                      <Button variant="ghost" size="icon" className="h-7 w-7">
                        <ArrowLeft className="h-3.5 w-3.5 rotate-180" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {acuerdosVinculados &&
        acuerdosVinculados.length === 0 &&
        meeting.action_items &&
        meeting.action_items.length > 0 && (
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Handshake className="h-4 w-4" />
                  <span>Los action items aún no se han sincronizado con el módulo de Acuerdos</span>
                </div>
                <Button variant="outline" size="sm" onClick={onSyncToAcuerdos} disabled={isSyncing}>
                  {isSyncing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Sincronizando...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 mr-1" /> Sincronizar ahora
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

      <Separator />

      {/* Next meeting and footer */}
      <div className="grid gap-4 md:grid-cols-2 text-sm">
        <div>
          <h4 className="font-medium mb-1">Próxima reunión</h4>
          {meeting.next_meeting_date ? (
            <p>
              {formatInTimezone(meeting.next_meeting_date, {
                dateStyle: "long",
                timeStyle: "short",
              })}
            </p>
          ) : (
            <p className="text-muted-foreground">No definida</p>
          )}
          {meeting.next_meeting_notes && (
            <p className="text-muted-foreground mt-1">{meeting.next_meeting_notes}</p>
          )}
        </div>
        <div>
          <h4 className="font-medium mb-1">Firma / Validación</h4>
          {meeting.signer ? (
            <p>{meeting.signer.full_name}</p>
          ) : meeting.signed_by ? (
            <p className="text-muted-foreground">Pendiente de firma</p>
          ) : (
            <p className="text-muted-foreground">No definido</p>
          )}
          <p className="text-xs text-muted-foreground mt-2">
            Minuta redactada por: {meeting.creator?.full_name || "—"}
          </p>
        </div>
      </div>

      {/* Notes */}
      {meeting.notes && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Notas adicionales</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap">{meeting.notes}</p>
          </CardContent>
        </Card>
      )}

      {/* Print / PDF styles */}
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

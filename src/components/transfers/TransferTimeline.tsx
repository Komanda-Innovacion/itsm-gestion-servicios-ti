import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  CheckCircle2,
  XCircle,
  Truck,
  Clock,
  User,
  AlertTriangle,
  Ban,
  MessageSquare,
  FilePlus2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AssetTransferEvent } from "@/types/transfers";

const EVENT_ICONS: Record<string, typeof Clock> = {
  SOLICITADA: FilePlus2,
  APROBADA: CheckCircle2,
  RECHAZADA: XCircle,
  ESCALADA: AlertTriangle,
  EN_TRANSITO: Truck,
  COMPLETADA: CheckCircle2,
  CANCELADA: Ban,
  COMENTARIO: MessageSquare,
};

const EVENT_COLORS: Record<string, string> = {
  SOLICITADA: "text-blue-500 bg-blue-500/10 border-blue-500/30",
  APROBADA: "text-emerald-600 bg-emerald-500/10 border-emerald-500/30",
  RECHAZADA: "text-red-600 bg-red-500/10 border-red-500/30",
  ESCALADA: "text-red-700 bg-red-600/10 border-red-600/30",
  EN_TRANSITO: "text-violet-600 bg-violet-500/10 border-violet-500/30",
  COMPLETADA: "text-green-700 bg-green-600/10 border-green-600/30",
  CANCELADA: "text-muted-foreground bg-muted border-border",
  COMENTARIO: "text-muted-foreground bg-muted border-border",
};

const EVENT_LABELS: Record<string, string> = {
  SOLICITADA: "Solicitud creada",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  ESCALADA: "Escalada por tiempo",
  EN_TRANSITO: "Movimiento iniciado",
  COMPLETADA: "Completada",
  CANCELADA: "Cancelada",
  COMENTARIO: "Comentario",
};

interface TransferTimelineProps {
  events: AssetTransferEvent[];
  className?: string;
}

export function TransferTimeline({ events, className }: TransferTimelineProps) {
  if (!events || events.length === 0) {
    return (
      <div className="text-sm text-muted-foreground py-4 text-center">
        Sin eventos registrados todavía.
      </div>
    );
  }

  return (
    <ol className={cn("relative border-l border-border ml-3 space-y-6", className)}>
      {[...events]
        .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
        .map((event) => {
          const Icon = EVENT_ICONS[event.event_type] ?? Clock;
          return (
            <li key={event.id} className="ml-6 relative">
              <span
                className={cn(
                  "absolute -left-[31px] flex h-8 w-8 items-center justify-center rounded-full border",
                  EVENT_COLORS[event.event_type] ?? EVENT_COLORS.COMENTARIO,
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {EVENT_LABELS[event.event_type] ?? event.event_type}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(event.created_at), "dd MMM yyyy, HH:mm", { locale: es })}
                  </span>
                </div>
                {event.user_name && (
                  <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                    <User className="h-3 w-3" />
                    {event.user_name}
                  </span>
                )}
                {event.comments && (
                  <p className="text-sm text-muted-foreground mt-1 whitespace-pre-wrap">
                    {event.comments}
                  </p>
                )}
              </div>
            </li>
          );
        })}
    </ol>
  );
}

export default TransferTimeline;

import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Circle, FileText, UserCheck, Percent, MessageSquare } from "lucide-react";
import type { AcuerdoHistorial } from "@/types/acuerdos";

interface AcuerdoTimelineProps {
  historial: AcuerdoHistorial[];
}

const accionIcon: Record<string, React.ElementType> = {
  creado: FileText,
  cambio_estado: Circle,
  cambio_responsable: UserCheck,
  actualizacion_avance: Percent,
  comentario: MessageSquare,
};

function getInitials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);
}

function getAccionLabel(accion: string): string {
  const labels: Record<string, string> = {
    creado: "Acuerdo creado",
    cambio_estado: "Cambio de estado",
    cambio_responsable: "Cambio de responsable",
    actualizacion_avance: "Avance actualizado",
    comentario: "Comentario agregado",
  };
  return labels[accion] || accion;
}

function getEstadoBadge(estado: string | null) {
  if (!estado) return null;
  const config: Record<
    string,
    { label: string; variant: "default" | "secondary" | "destructive" | "outline" }
  > = {
    pendiente: { label: "Pendiente", variant: "secondary" },
    en_proceso: { label: "En Proceso", variant: "default" },
    en_espera: { label: "En Espera", variant: "outline" },
    completado: { label: "Completado", variant: "default" },
    cancelado: { label: "Cancelado", variant: "secondary" },
    vencido: { label: "Vencido", variant: "destructive" },
  };
  const c = config[estado];
  return c ? <Badge variant={c.variant}>{c.label}</Badge> : null;
}

export function AcuerdoTimeline({ historial }: AcuerdoTimelineProps) {
  if (!historial || historial.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">No hay historial disponible</div>
    );
  }

  return (
    <ScrollArea className="h-[400px]">
      <div className="relative space-y-0">
        <div className="absolute left-[19px] top-2 bottom-2 w-[2px] bg-border" />
        {historial.map((entry, idx) => {
          const Icon = accionIcon[entry.accion] || Circle;
          return (
            <div key={entry.id || idx} className="relative flex gap-4 pb-6">
              <div className="relative z-10 flex-shrink-0">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
              </div>
              <div className="flex-1 min-w-0 pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{getAccionLabel(entry.accion)}</span>
                  {entry.valor_nuevo &&
                    entry.accion === "cambio_estado" &&
                    getEstadoBadge(entry.valor_nuevo)}
                  {entry.valor_anterior && entry.accion === "cambio_estado" && (
                    <>
                      <span className="text-xs text-muted-foreground">→</span>
                      {getEstadoBadge(entry.valor_nuevo)}
                    </>
                  )}
                </div>
                {entry.descripcion && (
                  <p className="text-sm text-muted-foreground mt-1">{entry.descripcion}</p>
                )}
                <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
                  {entry.user && (
                    <div className="flex items-center gap-1">
                      <Avatar className="h-5 w-5">
                        <AvatarFallback className="text-[10px]">
                          {getInitials(entry.user.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <span>{entry.user.full_name || "Usuario"}</span>
                    </div>
                  )}
                  <span>
                    {format(new Date(entry.created_at), "d 'de' MMM yyyy, HH:mm", { locale: es })}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ScrollArea>
  );
}

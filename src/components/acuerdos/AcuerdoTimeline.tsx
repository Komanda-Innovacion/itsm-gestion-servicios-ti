import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Circle, FileText, UserCheck, Percent, MessageSquare } from "lucide-react";
import type { AcuerdoHistorial } from "@/types/acuerdos";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BADGE_WARNING,
} from "@/components/gestion/gestionStyles";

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

const ESTADO_LABELS: Record<string, { label: string; className: string }> = {
  pendiente: { label: "Pendiente", className: GESTION_BADGE_NEUTRAL },
  en_proceso: { label: "En proceso", className: GESTION_BADGE_INFO },
  en_espera: { label: "En espera", className: GESTION_BADGE_WARNING },
  completado: { label: "Completado", className: GESTION_BADGE_SUCCESS },
  cancelado: { label: "Cancelado", className: GESTION_BADGE_NEUTRAL },
  vencido: { label: "Vencido", className: GESTION_BADGE_DANGER },
};

function getEstadoBadge(estado: string | null) {
  if (!estado) return null;
  const c = ESTADO_LABELS[estado];
  if (!c) return null;
  return (
    <Badge variant="outline" className={cn("h-5 px-2 text-[10px] font-medium", c.className)}>
      {c.label}
    </Badge>
  );
}

export function AcuerdoTimeline({ historial }: AcuerdoTimelineProps) {
  if (!historial || historial.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/[0.08] py-8 text-center text-xs text-slate-500">
        No hay historial disponible
      </div>
    );
  }

  return (
    <ScrollArea className="h-[400px] pr-3">
      <div className="relative">
        <div className="absolute bottom-2 left-[15px] top-2 w-px bg-white/[0.08]" />
        {historial.map((entry, idx) => {
          const Icon = accionIcon[entry.accion] || Circle;
          return (
            <div key={entry.id || idx} className="relative flex gap-3 pb-5">
              <div className="relative z-10 shrink-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#171C2A]">
                  <Icon className="h-3.5 w-3.5 text-slate-400" />
                </div>
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-200">
                    {getAccionLabel(entry.accion)}
                  </span>
                  {entry.valor_nuevo &&
                    entry.accion === "cambio_estado" &&
                    getEstadoBadge(entry.valor_nuevo)}
                  {entry.valor_anterior && entry.accion === "cambio_estado" && (
                    <>
                      <span className="text-[11px] text-slate-500">→</span>
                      {getEstadoBadge(entry.valor_nuevo)}
                    </>
                  )}
                </div>
                {entry.descripcion && (
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {entry.descripcion}
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                  {entry.user && (
                    <div className="flex items-center gap-1">
                      <Avatar className="h-4 w-4">
                        <AvatarFallback className="bg-white/[0.06] text-[8px] text-slate-400">
                          {getInitials(entry.user.full_name)}
                        </AvatarFallback>
                      </Avatar>
                      <span>{entry.user.full_name || "Usuario"}</span>
                    </div>
                  )}
                  <span className="tabular-nums">
                    {format(new Date(entry.created_at), "d MMM yyyy, HH:mm", { locale: es })}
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

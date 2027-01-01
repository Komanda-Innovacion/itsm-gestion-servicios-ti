import {
  CheckCircle2,
  Clock,
  AlertCircle,
  ArrowUpCircle,
  XCircle,
  ChevronDown,
} from "lucide-react";
import type { MeetingActionItem, ActionItemStatus } from "@/types/meetings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatInTimezone } from "@/config/timezone";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import {
  GESTION_BADGE_DANGER,
  GESTION_BADGE_INFO,
  GESTION_BADGE_NEUTRAL,
  GESTION_BADGE_SUCCESS,
  GESTION_BADGE_WARNING,
  GESTION_BUTTON_GHOST,
  GESTION_SELECT_CONTENT,
} from "@/components/gestion/gestionStyles";

interface ActionItemsTableProps {
  items: MeetingActionItem[];
  showStatusBadge?: boolean;
  onStatusChange?: (itemId: string, newStatus: ActionItemStatus) => void;
  isAdmin?: boolean;
}

const statusConfig: Record<
  ActionItemStatus,
  { icon: typeof Clock; label: string; className: string }
> = {
  pendiente: { icon: Clock, label: "Pendiente", className: GESTION_BADGE_NEUTRAL },
  en_progreso: { icon: ArrowUpCircle, label: "En progreso", className: GESTION_BADGE_INFO },
  completada: { icon: CheckCircle2, label: "Completada", className: GESTION_BADGE_SUCCESS },
  cancelada: { icon: XCircle, label: "Cancelada", className: GESTION_BADGE_DANGER },
};

const priorityColors: Record<string, string> = {
  baja: GESTION_BADGE_NEUTRAL,
  media: GESTION_BADGE_INFO,
  alta: GESTION_BADGE_WARNING,
  urgente: GESTION_BADGE_DANGER,
};

const DROPDOWN_ITEM =
  "cursor-pointer rounded-lg text-slate-200 focus:bg-white/[0.08] focus:text-slate-100";

export function ActionItemsTable({
  items,
  showStatusBadge = true,
  onStatusChange,
  isAdmin,
}: ActionItemsTableProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/[0.08] py-8 text-slate-400">
        <AlertCircle className="h-6 w-6 text-slate-500" />
        <p className="text-xs">No hay acciones pendientes</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/[0.06] bg-white/[0.02]">
            <th className="px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Tarea / Acción
            </th>
            <th className="px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Responsable
            </th>
            <th className="px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Prioridad
            </th>
            <th className="px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Fecha límite
            </th>
            {showStatusBadge && (
              <th className="px-3 py-2 text-left text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Estado
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const status = statusConfig[item.status] || statusConfig.pendiente;
            const StatusIcon = status.icon;
            return (
              <tr
                key={item.id}
                className="border-b border-white/[0.06] last:border-0 hover:bg-white/[0.02]"
              >
                <td className="px-3 py-2.5 text-xs text-slate-200">{item.description}</td>
                <td className="px-3 py-2.5 text-xs text-slate-300">
                  {item.assignee?.full_name || item.guest_assigned_to || "—"}
                </td>
                <td className="px-3 py-2.5">
                  <Badge
                    variant="outline"
                    className={cn(
                      "h-5 px-2 text-[10px] font-medium capitalize",
                      priorityColors[item.priority] || GESTION_BADGE_NEUTRAL,
                    )}
                  >
                    {item.priority}
                  </Badge>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-400 tabular-nums">
                  {item.deadline
                    ? formatInTimezone(item.deadline, {
                        day: "2-digit",
                        month: "short",
                        year: "2-digit",
                      })
                    : "—"}
                </td>
                {showStatusBadge && (
                  <td className="px-3 py-2.5">
                    {isAdmin && onStatusChange ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className={cn(
                              GESTION_BUTTON_GHOST,
                              "h-6 gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0 text-[10px] text-slate-300",
                              status.className,
                            )}
                          >
                            <StatusIcon className="h-3 w-3" />
                            {status.label}
                            <ChevronDown className="h-3 w-3" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                          align="start"
                          className={cn(GESTION_SELECT_CONTENT, "w-44 p-1")}
                        >
                          <DropdownMenuItem
                            onClick={() => onStatusChange(item.id, "pendiente")}
                            className={DROPDOWN_ITEM}
                          >
                            <Clock className="mr-2 h-3.5 w-3.5" /> Pendiente
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onStatusChange(item.id, "en_progreso")}
                            className={DROPDOWN_ITEM}
                          >
                            <ArrowUpCircle className="mr-2 h-3.5 w-3.5" /> En progreso
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onStatusChange(item.id, "completada")}
                            className={DROPDOWN_ITEM}
                          >
                            <CheckCircle2 className="mr-2 h-3.5 w-3.5" /> Completada
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onStatusChange(item.id, "cancelada")}
                            className={DROPDOWN_ITEM}
                          >
                            <XCircle className="mr-2 h-3.5 w-3.5" /> Cancelada
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <Badge
                        variant="outline"
                        className={cn(
                          "h-5 gap-1 px-2 text-[10px] font-medium",
                          status.className,
                        )}
                      >
                        <StatusIcon className="h-3 w-3" />
                        {status.label}
                      </Badge>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

import { useState } from "react";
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

interface ActionItemsTableProps {
  items: MeetingActionItem[];
  showStatusBadge?: boolean;
  onStatusChange?: (itemId: string, newStatus: ActionItemStatus) => void;
  isAdmin?: boolean;
}

const statusConfig = {
  pendiente: { icon: Clock, label: "Pendiente", variant: "secondary" as const },
  en_progreso: { icon: ArrowUpCircle, label: "En Progreso", variant: "default" as const },
  completada: { icon: CheckCircle2, label: "Completada", variant: "outline" as const },
  cancelada: { icon: XCircle, label: "Cancelada", variant: "destructive" as const },
};

const priorityColors = {
  baja: "bg-gray-100 text-gray-700",
  media: "bg-blue-100 text-blue-700",
  alta: "bg-amber-100 text-amber-700",
  urgente: "bg-red-100 text-red-700",
};

export function ActionItemsTable({
  items,
  showStatusBadge = true,
  onStatusChange,
  isAdmin,
}: ActionItemsTableProps) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-muted-foreground">
        <AlertCircle className="h-8 w-8" />
        <p className="type-body">No hay acciones pendientes</p>
      </div>
    );
  }

  const handleStatusClick = (item: MeetingActionItem) => {
    if (!onStatusChange || !isAdmin) return;
    const statuses: ActionItemStatus[] = ["pendiente", "en_progreso", "completada", "cancelada"];
    const currentIndex = statuses.indexOf(item.status);
    const nextStatus = statuses[(currentIndex + 1) % statuses.length];
    onStatusChange(item.id, nextStatus);
  };

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b">
            <th className="text-left font-medium py-2 px-3">Tarea / Acción</th>
            <th className="text-left font-medium py-2 px-3">Responsable</th>
            <th className="text-left font-medium py-2 px-3">Prioridad</th>
            <th className="text-left font-medium py-2 px-3">Fecha Límite</th>
            {showStatusBadge && <th className="text-left font-medium py-2 px-3">Estado</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const status = statusConfig[item.status];
            const StatusIcon = status.icon;
            return (
              <tr key={item.id} className="border-b last:border-0 hover:bg-muted/50">
                <td className="py-2 px-3">{item.description}</td>
                <td className="py-2 px-3">
                  {item.assignee?.full_name || item.guest_assigned_to || "—"}
                </td>
                <td className="py-2 px-3">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${priorityColors[item.priority]}`}
                  >
                    {item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}
                  </span>
                </td>
                <td className="py-2 px-3">
                  {item.deadline
                    ? formatInTimezone(item.deadline, {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "—"}
                </td>
                {showStatusBadge && (
                  <td className="py-2 px-3">
                    {isAdmin && onStatusChange ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-auto p-1">
                            <Badge
                              variant={status.variant}
                              className="gap-1 cursor-pointer hover:opacity-80"
                            >
                              <StatusIcon className="h-3 w-3" />
                              {status.label}
                              <ChevronDown className="h-3 w-3 ml-1" />
                            </Badge>
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuItem onClick={() => onStatusChange(item.id, "pendiente")}>
                            <Clock className="h-4 w-4 mr-2" /> Pendiente
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onStatusChange(item.id, "en_progreso")}>
                            <ArrowUpCircle className="h-4 w-4 mr-2" /> En Progreso
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onStatusChange(item.id, "completada")}>
                            <CheckCircle2 className="h-4 w-4 mr-2" /> Completada
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onStatusChange(item.id, "cancelada")}>
                            <XCircle className="h-4 w-4 mr-2" /> Cancelada
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : (
                      <Badge variant={status.variant} className="gap-1">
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

import React, { useState } from "react";
import { Edit, MoreHorizontal, Trash, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import TonerStatusEditor from "./TonerStatusEditor";
import TonerEmptyState from "./TonerEmptyState";

interface TonerTrackingTableProps {
  records: any[];
  onEdit: (record: any) => void;
  onDelete: (recordId: string) => void;
  onView: (record: any) => void;
  onStatusUpdate?: () => void;
}

const TonerTrackingTable: React.FC<TonerTrackingTableProps> = ({
  records,
  onEdit,
  onDelete,
  onView,
  onStatusUpdate,
}) => {
  const [editingStatusRecord, setEditingStatusRecord] = useState<any>(null);

  if (records.length === 0) {
    return <TonerEmptyState type="no-results" />;
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "-";
    const [year, month, day] = dateString.split("T")[0].split("-").map(Number);
    return new Date(year, month - 1, day).toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const calculateYield = (finalCounter: number | null, initialCounter: number | null) => {
    if (!finalCounter || !initialCounter) return null;
    const yieldValue = finalCounter - initialCounter;
    return yieldValue >= 0 ? yieldValue : null;
  };

  const getStatusBadge = (status: string, record: any) => {
    const config: Record<string, { label: string; className: string }> = {
      en_stock: {
        label: "En Stock",
        className: "bg-amber-500/10 text-amber-600 border-amber-500/20 hover:bg-amber-500/20",
      },
      instalado: {
        label: "Instalado",
        className: "bg-blue-500/10 text-blue-600 border-blue-500/20 hover:bg-blue-500/20",
      },
      agotado: {
        label: "Agotado",
        className: "bg-rose-500/10 text-rose-600 border-rose-500/20 hover:bg-rose-500/20",
      },
    };

    const statusConfig = config[status] || { label: status, className: "bg-muted" };

    return (
      <Badge
        variant="outline"
        className={cn(
          "font-medium cursor-pointer transition-transform hover:scale-105",
          statusConfig.className,
        )}
        onClick={() => setEditingStatusRecord(record)}
      >
        {statusConfig.label}
      </Badge>
    );
  };

  const handleStatusUpdate = () => {
    setEditingStatusRecord(null);
    onStatusUpdate?.();
  };

  return (
    <>
      <div className="rounded-lg border overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b bg-muted/30">
              <th className="h-11 px-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Tóner
              </th>
              <th className="h-11 px-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden sm:table-cell">
                Unidad
              </th>
              <th className="h-11 px-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Estado
              </th>
              <th className="h-11 px-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">
                Instalación
              </th>
              <th className="h-11 px-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden lg:table-cell">
                Rendimiento
              </th>
              <th className="h-11 px-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider hidden md:table-cell">
                Costo
              </th>
              <th className="h-11 px-4 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {records.map((record: any, index: number) => {
              const yieldValue = calculateYield(record.final_counter, record.initial_counter);

              return (
                <tr
                  key={record.id}
                  className="group transition-colors hover:bg-muted/50 animate-fade-in"
                  style={{ animationDelay: `${index * 30}ms` }}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-start gap-2">
                      <div className="h-2 w-2 rounded-full bg-primary/60 mt-2 flex-shrink-0" />
                      <div>
                        <div className="font-medium">
                          {record.toner_description || "Sin descripción"}
                        </div>
                        <div className="text-xs text-muted-foreground sm:hidden">
                          {record.business_unit_name || "-"}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell">
                    <span className="text-sm">{record.business_unit_name || "-"}</span>
                  </td>
                  <td className="px-4 py-3">{getStatusBadge(record.status, record)}</td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {formatDate(record.installation_date)}
                    </span>
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    {yieldValue !== null ? (
                      <div>
                        <span className="font-medium text-emerald-600">
                          {yieldValue.toLocaleString()} págs
                        </span>
                        <div className="text-xs text-muted-foreground">
                          {record.initial_counter?.toLocaleString()} →{" "}
                          {record.final_counter?.toLocaleString()}
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    {record.toner_cost ? (
                      <span className="font-medium">${record.toner_cost.toFixed(2)}</span>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => onView(record)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Ver detalles</TooltipContent>
                      </Tooltip>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-8 w-8">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                          <DropdownMenuLabel>Acciones</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem onClick={() => onView(record)}>
                            <Eye className="mr-2 h-4 w-4" />
                            Ver Detalles
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onEdit(record)}>
                            <Edit className="mr-2 h-4 w-4" />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => onDelete(record.id)}
                          >
                            <Trash className="mr-2 h-4 w-4" />
                            Eliminar
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Status Editor Dialog */}
      <TonerStatusEditor
        open={!!editingStatusRecord}
        onClose={() => setEditingStatusRecord(null)}
        record={editingStatusRecord}
        onUpdate={handleStatusUpdate}
      />
    </>
  );
};

export default TonerTrackingTable;

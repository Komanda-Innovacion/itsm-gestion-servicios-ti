import React from "react";
import { Eye, Edit } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate } from "@/utils/formatters";
import { cn } from "@/lib/utils";
import TonerEmptyState from "./TonerEmptyState";
import { TonerTableSkeleton } from "./TonerPageSkeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface TonerConsultationTableProps {
  records: any[];
  onView: (record: any) => void;
  onEdit: (record: any) => void;
  isLoading: boolean;
}

const TonerConsultationTable: React.FC<TonerConsultationTableProps> = ({
  records,
  onView,
  onEdit,
  isLoading,
}) => {
  const getStatusBadge = (status: string) => {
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
      <Badge variant="outline" className={cn("font-medium", statusConfig.className)}>
        {statusConfig.label}
      </Badge>
    );
  };

  if (isLoading) {
    return <TonerTableSkeleton />;
  }

  if (records.length === 0) {
    return <TonerEmptyState type="no-results" />;
  }

  return (
    <div className="rounded-lg border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableHead className="font-semibold">Tóner</TableHead>
            <TableHead className="hidden sm:table-cell font-semibold">Unidad de Negocio</TableHead>
            <TableHead className="font-semibold">Estado</TableHead>
            <TableHead className="hidden md:table-cell font-semibold">Instalación</TableHead>
            <TableHead className="hidden lg:table-cell font-semibold">Rendimiento</TableHead>
            <TableHead className="hidden md:table-cell font-semibold">Costo</TableHead>
            <TableHead className="text-right font-semibold">Acciones</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {records.map((record, index) => (
            <TableRow
              key={record.id}
              className="group transition-colors animate-fade-in"
              style={{ animationDelay: `${index * 30}ms` }}
            >
              <TableCell>
                <div className="flex items-start gap-2">
                  <div className="h-2 w-2 rounded-full bg-primary/60 mt-2 flex-shrink-0" />
                  <div>
                    <div className="font-medium">
                      {record.toner_description || "Sin descripción"}
                    </div>
                    {record.toner_brand && (
                      <div className="text-xs text-muted-foreground">
                        {record.toner_brand} {record.toner_model}
                      </div>
                    )}
                    <div className="text-xs text-muted-foreground sm:hidden mt-1">
                      {record.business_unit_name}
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <span className="text-sm">{record.business_unit_name || "-"}</span>
              </TableCell>
              <TableCell>{getStatusBadge(record.status)}</TableCell>
              <TableCell className="hidden md:table-cell">
                <span className="text-sm text-muted-foreground">
                  {record.installation_date ? formatDate(record.installation_date) : "-"}
                </span>
              </TableCell>
              <TableCell className="hidden lg:table-cell">
                {record.calculated_yield ? (
                  <span className="font-medium text-emerald-600">
                    {record.calculated_yield.toLocaleString()} págs
                  </span>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell className="hidden md:table-cell">
                {record.toner_cost ? (
                  <span className="font-medium">{formatCurrency(record.toner_cost)}</span>
                ) : (
                  <span className="text-muted-foreground">-</span>
                )}
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onView(record)}
                        className="h-8 w-8"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Ver detalles</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onEdit(record)}
                        className="h-8 w-8"
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Editar estado</TooltipContent>
                  </Tooltip>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};

export default TonerConsultationTable;

import { format } from "date-fns";
import { es } from "date-fns/locale";
import { ArrowRight, Eye, Laptop } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import TransferStatusBadge from "@/components/transfers/TransferStatusBadge";
import TransferTypeBadge from "@/components/transfers/TransferTypeBadge";
import { TransferWithRelations } from "@/types/transfers";

interface TransferTableProps {
  transfers: TransferWithRelations[];
  onView: (transfer: TransferWithRelations) => void;
  isLoading?: boolean;
  showAssetColumn?: boolean;
}

export function TransferTable({
  transfers,
  onView,
  isLoading,
  showAssetColumn = true,
}: TransferTableProps) {
  if (isLoading) {
    return (
      <div className="space-y-2 p-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (transfers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
        <Laptop className="h-10 w-10 text-muted-foreground/40" />
        <p className="text-sm font-medium">No hay transferencias registradas</p>
        <p className="text-xs text-muted-foreground">
          Usa los filtros o crea una nueva transferencia.
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Transferencia</TableHead>
          {showAssetColumn && <TableHead>Activo</TableHead>}
          <TableHead>Origen → Destino</TableHead>
          <TableHead className="hidden md:table-cell">Tipo</TableHead>
          <TableHead>Estado</TableHead>
          <TableHead className="hidden lg:table-cell">Solicitante</TableHead>
          <TableHead className="hidden sm:table-cell">Fecha solicitud</TableHead>
          <TableHead className="text-right">Acciones</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {transfers.map((transfer) => (
          <TableRow key={transfer.id} className="cursor-pointer" onClick={() => onView(transfer)}>
            <TableCell>
              <span className="font-mono text-sm font-semibold">{transfer.transfer_number}</span>
              {transfer.urgency_level === "CRITICA" && (
                <span className="ml-2 inline-flex items-center rounded-full bg-red-600/15 px-2 py-0.5 text-xs font-semibold text-red-700">
                  Crítica
                </span>
              )}
              {transfer.status === "ESCALADA" && (
                <span className="ml-2 inline-flex items-center rounded-full bg-red-600/20 px-2 py-0.5 text-xs font-semibold text-red-700">
                  Escalada
                </span>
              )}
            </TableCell>
            {showAssetColumn && (
              <TableCell className="max-w-[240px]">
                <p className="truncate text-sm">{transfer.asset_description}</p>
                <p className="text-xs text-muted-foreground">
                  {transfer.asset?.serial_number ?? ""}
                </p>
              </TableCell>
            )}
            <TableCell className="max-w-[220px]">
              <div className="flex items-center gap-1.5 text-sm">
                <span className="truncate">{transfer.from_business_unit_name}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate font-medium">{transfer.to_business_unit_name}</span>
              </div>
            </TableCell>
            <TableCell className="hidden md:table-cell">
              <TransferTypeBadge type={transfer.transfer_type} />
            </TableCell>
            <TableCell>
              <TransferStatusBadge status={transfer.status} />
            </TableCell>
            <TableCell className="hidden lg:table-cell text-sm">
              {transfer.requested_by_name}
            </TableCell>
            <TableCell className="hidden sm:table-cell text-sm text-muted-foreground whitespace-nowrap">
              {format(new Date(transfer.request_date), "dd/MM/yyyy", { locale: es })}
            </TableCell>
            <TableCell className="text-right">
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  onView(transfer);
                }}
              >
                <Eye className="mr-1.5 h-4 w-4" />
                Ver
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export default TransferTable;

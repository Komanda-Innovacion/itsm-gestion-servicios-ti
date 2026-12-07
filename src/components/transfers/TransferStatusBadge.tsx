import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { TransferStatus, TRANSFER_STATUS_LABELS } from "@/types/transfers";

const STATUS_STYLES: Record<TransferStatus, string> = {
  SOLICITADA: "bg-blue-500/15 text-blue-600 border-blue-500/30",
  PENDIENTE_APROBACION: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  APROBADA: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  RECHAZADA: "bg-red-500/15 text-red-600 border-red-500/30",
  EN_TRANSITO: "bg-violet-500/15 text-violet-600 border-violet-500/30",
  COMPLETADA: "bg-green-600/15 text-green-700 border-green-600/30",
  CANCELADA: "bg-muted text-muted-foreground border-border",
  ESCALADA: "bg-red-600/15 text-red-700 border-red-600/40",
};

export function TransferStatusBadge({
  status,
  className,
}: {
  status: TransferStatus;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("whitespace-nowrap border", STATUS_STYLES[status], className)}
    >
      {TRANSFER_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export default TransferStatusBadge;

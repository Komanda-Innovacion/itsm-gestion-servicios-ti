import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { TransferType, TRANSFER_TYPE_LABELS } from "@/types/transfers";

const TYPE_STYLES: Record<TransferType, string> = {
  URGENCIA_OPERATIVA: "bg-red-500/15 text-red-600 border-red-500/30",
  REUBICACION_PLANEADA: "bg-blue-500/15 text-blue-600 border-blue-500/30",
  BAJA_Y_REMPLAZO: "bg-orange-500/15 text-orange-600 border-orange-500/30",
  PRESTAMO_TEMPORAL: "bg-cyan-500/15 text-cyan-600 border-cyan-500/30",
  REESTRUCTURACION: "bg-violet-500/15 text-violet-600 border-violet-500/30",
  OTRO: "bg-muted text-muted-foreground border-border",
};

export function TransferTypeBadge({ type, className }: { type: TransferType; className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn("whitespace-nowrap border", TYPE_STYLES[type], className)}
    >
      {TRANSFER_TYPE_LABELS[type] ?? type}
    </Badge>
  );
}

export function UrgencyBadge({ urgency }: { urgency: string }) {
  const styles: Record<string, string> = {
    CRITICA: "bg-red-600/20 text-red-700 border-red-600/40",
    ALTA: "bg-orange-500/20 text-orange-700 border-orange-500/40",
    NORMAL: "bg-muted text-muted-foreground border-border",
  };
  const labels: Record<string, string> = { CRITICA: "Crítica", ALTA: "Alta", NORMAL: "Normal" };
  return (
    <Badge
      variant="outline"
      className={cn("whitespace-nowrap border", styles[urgency] ?? styles.NORMAL)}
    >
      {labels[urgency] ?? urgency}
    </Badge>
  );
}

export default TransferTypeBadge;

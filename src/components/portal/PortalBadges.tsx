import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const STATUS_LABELS: Record<string, string> = {
  sin_asignar: "Sin asignar",
  nuevo: "Nuevo",
  abierto: "Abierto",
  pendiente: "Pendiente",
  cerrado: "Cerrado",
};

export const STATUS_COLORS: Record<string, string> = {
  sin_asignar: "bg-slate-500",
  nuevo: "bg-blue-500",
  abierto: "bg-emerald-600",
  pendiente: "bg-amber-500",
  cerrado: "bg-slate-400",
};

export const PRIORITY_LABELS: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

export const PRIORITY_COLORS: Record<string, string> = {
  baja: "bg-slate-500",
  media: "bg-blue-500",
  alta: "bg-orange-500",
  critica: "bg-red-600",
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant="secondary" className={cn("gap-1.5 text-xs", className)}>
      <span
        className={cn("h-2 w-2 rounded-full shrink-0", STATUS_COLORS[status] ?? "bg-slate-400")}
      />
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

export function PriorityBadge({ priority, className }: { priority: string; className?: string }) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 text-xs", className)}>
      <span
        className={cn("h-2 w-2 rounded-full shrink-0", PRIORITY_COLORS[priority] ?? "bg-slate-400")}
      />
      {PRIORITY_LABELS[priority] ?? priority}
    </Badge>
  );
}

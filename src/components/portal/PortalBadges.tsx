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
  sin_asignar: "bg-slate-400",
  nuevo: "bg-sky-400",
  abierto: "bg-emerald-400",
  pendiente: "bg-amber-400",
  cerrado: "bg-slate-500",
};

export const PRIORITY_LABELS: Record<string, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta",
  critica: "Crítica",
};

export const PRIORITY_COLORS: Record<string, string> = {
  baja: "bg-slate-400",
  media: "bg-sky-400",
  alta: "bg-orange-400",
  critica: "bg-rose-400",
};

export function StatusBadge({
  status,
  waiting = false,
  className,
}: {
  status: string;
  waiting?: boolean;
  className?: string;
}) {
  const resolved = status === "cerrado";
  const label = resolved ? "Resuelto" : waiting ? "Esperando respuesta" : "Abierto";
  const dotColor = resolved ? "bg-emerald-400" : waiting ? "bg-amber-400" : "bg-sky-400";

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 rounded-full border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-200",
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotColor)} />
      {label}
    </Badge>
  );
}

export function PriorityBadge({ priority, className }: { priority: string; className?: string }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 rounded-full border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium text-slate-300",
        className,
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-full",
          PRIORITY_COLORS[priority] ?? "bg-slate-400",
        )}
      />
      {PRIORITY_LABELS[priority] ?? priority}
    </Badge>
  );
}

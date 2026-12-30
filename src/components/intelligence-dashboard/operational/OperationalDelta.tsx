import { Minus, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface OperationalDeltaProps {
  change: number | null | undefined;
  className?: string;
}

/** Variación porcentual del periodo contra el anterior, sin caja ni fondo. */
export function OperationalDelta({ change, className }: OperationalDeltaProps) {
  if (typeof change !== "number" || !Number.isFinite(change)) return null;
  const positiva = change > 0;
  const negativa = change < 0;
  const Icono = positiva ? TrendingUp : negativa ? TrendingDown : Minus;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium tabular-nums",
        positiva && "text-emerald-300",
        negativa && "text-red-300",
        !positiva && !negativa && "text-slate-400",
        className,
      )}
      title="Variación contra el periodo anterior"
    >
      <Icono className="h-3 w-3" aria-hidden="true" />
      {positiva ? "+" : negativa ? "−" : ""}
      {Math.abs(change).toFixed(1)}%
    </span>
  );
}

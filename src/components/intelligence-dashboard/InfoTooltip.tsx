import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface InfoTooltipProps {
  /** Nombre accesible del botón; describe el dato que explica. */
  label: string;
  children: ReactNode;
  className?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "right" | "bottom" | "left";
}

/**
 * Icono `i` discreto con explicación bajo demanda.
 * Usa Popover en lugar de Tooltip para que funcione con teclado y pantallas táctiles.
 */
export function InfoTooltip({
  label,
  children,
  className,
  align = "start",
  side = "bottom",
}: InfoTooltipProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "ki-focus-ring inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-200",
            className,
          )}
        >
          <Info className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        side={side}
        sideOffset={6}
        collisionPadding={12}
        className="ki-portal w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-white/10 bg-[#171C2A] p-3 text-xs leading-relaxed text-slate-300 shadow-2xl shadow-black/40"
      >
        <div className="space-y-1.5">{children}</div>
      </PopoverContent>
    </Popover>
  );
}

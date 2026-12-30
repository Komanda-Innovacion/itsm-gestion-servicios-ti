import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { Loader2 } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface IconActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  label: string;
  icon: LucideIcon;
  loading?: boolean;
  tone?: "default" | "danger" | "accent";
}

const TONOS: Record<NonNullable<IconActionButtonProps["tone"]>, string> = {
  default: "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100",
  danger: "text-slate-400 hover:bg-red-500/10 hover:text-red-300",
  accent: "text-slate-400 hover:bg-[#6366F1]/15 hover:text-indigo-300",
};

/** Botón icon-only con tooltip y nombre accesible obligatorio. */
export function IconActionButton({
  label,
  icon: Icono,
  loading = false,
  tone = "default",
  className,
  disabled,
  ...props
}: IconActionButtonProps) {
  const deshabilitado = disabled || loading;
  return (
    <TooltipProvider delayDuration={250}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={label}
            disabled={deshabilitado}
            className={cn(
              "ki-focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-40",
              TONOS[tone],
              className,
            )}
            {...props}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Icono className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          sideOffset={6}
          className="ki-portal rounded-lg border border-white/10 bg-[#171C2A] px-2.5 py-1.5 text-[11px] font-medium text-slate-100 shadow-xl"
        >
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

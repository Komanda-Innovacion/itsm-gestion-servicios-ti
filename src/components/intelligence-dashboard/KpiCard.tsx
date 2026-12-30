import type { ReactNode } from "react";
import { InfoTooltip } from "./InfoTooltip";

interface KpiCardProps {
  label: string;
  value: ReactNode;
  suffix?: string;
  delta?: ReactNode;
  subline: ReactNode;
  tooltipLabel: string;
  tooltip: ReactNode;
  isLoading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  action?: ReactNode;
}

export function KpiCard({
  label,
  value,
  suffix,
  delta,
  subline,
  tooltipLabel,
  tooltip,
  isLoading = false,
  error = false,
  onRetry,
  action,
}: KpiCardProps) {
  return (
    <article className="ki-card flex min-h-[132px] min-w-0 flex-col justify-between p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-medium uppercase leading-4 tracking-wider text-slate-400">
          {label}
        </h3>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          <InfoTooltip label={tooltipLabel} align="end">
            {tooltip}
          </InfoTooltip>
        </div>
      </div>

      {isLoading ? (
        <div className="mt-4 space-y-2.5" aria-hidden="true">
          <div className="h-8 w-24 animate-pulse rounded-lg bg-white/[0.06]" />
          <div className="h-3 w-36 animate-pulse rounded bg-white/[0.05]" />
        </div>
      ) : error ? (
        <div className="mt-3">
          <p className="text-3xl font-semibold leading-none tracking-tight text-slate-400">—</p>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
            <span>No disponible</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="ki-focus-ring rounded text-indigo-300 underline-offset-2 hover:underline"
              >
                Reintentar
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-3 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
            <span className="text-3xl font-semibold leading-none tracking-tight text-slate-50 tabular-nums">
              {value}
            </span>
            {suffix && (
              <span className="text-xs font-medium text-slate-400 tabular-nums">{suffix}</span>
            )}
            {delta}
          </div>
          <p className="mt-2 truncate text-xs leading-5 text-slate-400 tabular-nums">{subline}</p>
        </div>
      )}
    </article>
  );
}

import * as React from "react";
import { useState } from "react";
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarDays, CalendarIcon } from "lucide-react";
import { DateRange } from "react-day-picker";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type DateRangeSelectorProps = {
  onChange: (range: DateRange | undefined) => void;
  value?: DateRange;
  className?: string;
  align?: "start" | "center" | "end";
  variant?: "default" | "dark";
  compact?: boolean;
};

const DateRangeSelector: React.FC<DateRangeSelectorProps> = ({
  onChange,
  value,
  className,
  align = "start",
  variant = "default",
  compact = false,
}) => {
  const today = new Date();
  const [internalRange, setInternalRange] = useState<DateRange | undefined>({
    from: startOfMonth(today),
    to: endOfMonth(today),
  });

  const date = value !== undefined ? value : internalRange;
  const setDate = (next: DateRange | undefined) => {
    if (value === undefined) setInternalRange(next);
    onChange(next);
  };

  const presetRanges = [
    {
      label: "Este mes",
      action: () => setDate({ from: startOfMonth(today), to: endOfMonth(today) }),
    },
    {
      label: "Mes anterior",
      action: () => {
        const lastMonth = subMonths(today, 1);
        setDate({ from: startOfMonth(lastMonth), to: endOfMonth(lastMonth) });
      },
    },
    {
      label: "Últimos 3 meses",
      action: () => {
        const threeMonthsAgo = subMonths(today, 2);
        setDate({ from: startOfMonth(threeMonthsAgo), to: endOfMonth(today) });
      },
    },
  ];

  const formatDateRange = (range: DateRange | undefined) => {
    if (!range?.from) return "Seleccione un rango de fechas";
    if (!range.to) return `Desde ${format(range.from, "d MMM yyyy", { locale: es })}`;
    return `${format(range.from, "d MMM yyyy", { locale: es })} - ${format(range.to, "d MMM yyyy", { locale: es })}`;
  };

  const dark = variant === "dark";

  return (
    <div
      className={cn(
        "flex items-center gap-2",
        !compact && "mb-4 flex-col items-start sm:flex-row",
        className,
      )}
    >
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            className={cn(
              "justify-start text-left font-normal",
              compact ? "h-9 w-auto" : "w-full sm:w-auto",
              !date && "text-muted-foreground",
              dark &&
                "ki-focus-ring gap-2 rounded-lg border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-slate-200 hover:border-white/[0.14] hover:bg-white/[0.05]",
            )}
          >
            {dark ? (
              <CalendarDays className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            ) : (
              <CalendarIcon className="mr-2 h-4 w-4" />
            )}
            <span className={cn(dark && "tabular-nums")}>{formatDateRange(date)}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent
          className={cn(
            "w-auto p-0",
            dark && "ki-portal rounded-2xl border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/40",
          )}
          align={align}
        >
          <Calendar
            initialFocus
            mode="range"
            defaultMonth={date?.from}
            selected={date}
            onSelect={setDate}
            numberOfMonths={compact ? 1 : 2}
            className="pointer-events-auto"
          />
          <div
            className={cn(
              "flex flex-wrap justify-end gap-1 border-t p-2",
              dark && "border-white/[0.06]",
            )}
          >
            {presetRanges.map((preset, index) => (
              <Button
                key={index}
                variant="outline"
                size="sm"
                onClick={preset.action}
                className={cn(
                  dark &&
                    "h-7 rounded-lg border-transparent bg-transparent px-2.5 text-[11px] font-medium text-slate-300 hover:bg-white/[0.06] hover:text-slate-50",
                )}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
};

export default DateRangeSelector;

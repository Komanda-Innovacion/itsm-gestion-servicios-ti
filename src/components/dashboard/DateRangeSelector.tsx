import * as React from "react";
import { useState, useEffect } from "react";
import { format, startOfMonth, endOfMonth } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import { DateRange } from "react-day-picker";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

type DateRangeSelectorProps = {
  onChange: (range: DateRange | undefined) => void;
  className?: string;
};

const DateRangeSelector: React.FC<DateRangeSelectorProps> = ({ onChange, className }) => {
  // Inicializar con el mes actual
  const today = new Date();
  const [date, setDate] = useState<DateRange | undefined>({
    from: startOfMonth(today),
    to: endOfMonth(today),
  });

  useEffect(() => {
    // Notificar cambio de fechas al componente padre
    onChange(date);
  }, [date, onChange]);

  // Opciones de rangos predefinidos
  const presetRanges = [
    {
      label: "Este mes",
      action: () => {
        const newRange = {
          from: startOfMonth(today),
          to: endOfMonth(today),
        };
        setDate(newRange);
      },
    },
    {
      label: "Mes anterior",
      action: () => {
        const lastMonth = new Date(today);
        lastMonth.setMonth(lastMonth.getMonth() - 1);
        const newRange = {
          from: startOfMonth(lastMonth),
          to: endOfMonth(lastMonth),
        };
        setDate(newRange);
      },
    },
    {
      label: "Últimos 3 meses",
      action: () => {
        const threeMonthsAgo = new Date(today);
        threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
        const newRange = {
          from: startOfMonth(threeMonthsAgo),
          to: endOfMonth(today),
        };
        setDate(newRange);
      },
    },
  ];

  const formatDateRange = (range: DateRange | undefined) => {
    if (!range) return "Seleccione un rango de fechas";
    if (!range.from) return "Seleccione un rango de fechas";
    if (!range.to) return `Desde ${format(range.from, "d MMM yyyy", { locale: es })}`;
    return `${format(range.from, "d MMM yyyy", { locale: es })} - ${format(range.to, "d MMM yyyy", { locale: es })}`;
  };

  return (
    <div className={cn("flex flex-col sm:flex-row items-start sm:items-center gap-2 mb-4", className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant={"outline"}
            className={cn(
              "justify-start text-left font-normal w-full sm:w-auto",
              !date && "text-muted-foreground",
            )}
          >
            <CalendarIcon className="mr-2 h-4 w-4" />
            {formatDateRange(date)}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            initialFocus
            mode="range"
            defaultMonth={date?.from}
            selected={date}
            onSelect={setDate}
            numberOfMonths={2}
            className="pointer-events-auto"
          />
          <div className="flex justify-end gap-2 p-3 border-t">
            {presetRanges.map((preset, index) => (
              <Button key={index} variant="outline" size="sm" onClick={preset.action}>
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

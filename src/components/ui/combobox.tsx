import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface ComboboxProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  className?: string;
  contentClassName?: string;
  disabled?: boolean;
}

export function Combobox({
  options,
  value,
  onChange,
  placeholder = "Seleccionar opción...",
  searchPlaceholder = "Buscar...",
  emptyText = "No se encontraron resultados.",
  className,
  contentClassName,
  disabled = false,
}: ComboboxProps) {
  const [open, setOpen] = React.useState(false);

  return (
    <Popover
      open={disabled ? false : open}
      onOpenChange={(nextOpen) => {
        if (!disabled) setOpen(nextOpen);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={disabled ? false : open}
          disabled={disabled}
          className={cn(
            "w-full justify-between rounded-lg border-white/[0.08] bg-[#0B0E14] font-normal text-slate-100 hover:bg-[#0B0E14] hover:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:ring-offset-0 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 active:bg-[#0B0E14] data-[state=open]:border-indigo-500 data-[state=open]:bg-[#0B0E14] data-[state=open]:text-slate-100 data-[state=open]:ring-2 data-[state=open]:ring-indigo-500/20 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          {value ? options.find((option) => option.value === value)?.label : placeholder}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className={cn(
          "w-[280px] rounded-xl border border-white/[0.08] bg-[#171C2A] p-0 text-slate-100 shadow-2xl shadow-black/60",
          contentClassName,
        )}
      >
        <Command className="bg-transparent text-slate-100 [&_[cmdk-input-wrapper]]:border-white/[0.08] [&_[cmdk-group-heading]]:text-slate-500">
          <CommandInput
            placeholder={searchPlaceholder}
            className="text-slate-100 placeholder:text-slate-500"
          />
          <CommandList>
            <CommandEmpty className="py-6 text-center text-xs text-slate-500">
              {emptyText}
            </CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.label}
                  className="rounded-lg text-slate-100 data-[selected='true']:bg-white/[0.08] data-[selected='true']:text-slate-100"
                  onSelect={() => {
                    onChange(option.value === value ? "" : option.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === option.value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {option.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

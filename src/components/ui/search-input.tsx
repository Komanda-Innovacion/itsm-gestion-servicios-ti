import React, { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/useDebounce";
import { cn } from "@/lib/utils";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  delay?: number;
  className?: string;
  inputClassName?: string;
  id?: string;
  disabled?: boolean;
}

/**
 * Entrada de búsqueda estandarizada: muestra lo que se escribe de inmediato y
 * notifica al padre solo después del retraso configurado (debounce).
 */
export function SearchInput({
  value,
  onChange,
  placeholder = "Buscar...",
  delay = 300,
  className,
  inputClassName,
  id,
  disabled,
}: SearchInputProps) {
  const [internalValue, setInternalValue] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);
  const debouncedValue = useDebounce(internalValue, delay);
  const lastEmittedRef = useRef(value);

  // Sincroniza cambios externos (por ejemplo, al limpiar todos los filtros).
  // Se ajusta el estado durante el render (patrón recomendado por React) para
  // evitar el setState síncrono dentro de un efecto.
  if (value !== previousValue) {
    setPreviousValue(value);
    setInternalValue(value);
  }

  // Mantiene sincronizada la referencia con el valor externo para no reemitirlo.
  useEffect(() => {
    lastEmittedRef.current = value;
  }, [value]);

  // Notifica únicamente cuando el valor debounced realmente cambió.
  useEffect(() => {
    if (debouncedValue !== lastEmittedRef.current) {
      lastEmittedRef.current = debouncedValue;
      onChange(debouncedValue);
    }
  }, [debouncedValue, onChange]);

  return (
    <div className={cn("relative flex items-center", className)}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
      <Input
        id={id}
        value={internalValue}
        onChange={(e) => setInternalValue(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={cn("pl-9 pr-9", inputClassName)}
      />
      {internalValue && (
        <button
          type="button"
          onClick={() => setInternalValue("")}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Limpiar búsqueda"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

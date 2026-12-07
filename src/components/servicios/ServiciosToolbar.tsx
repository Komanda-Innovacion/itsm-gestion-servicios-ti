/**
 * Barra de filtros del módulo de Servicios.
 *
 * Sticky, con búsqueda con icono y limpieza, filtros a la derecha, contador de
 * resultados y chips de filtros activos. Antes cada pantalla armaba su propio
 * grid de controles en una tarjeta, sin estado activo ni forma de limpiarlos.
 */
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ChipFiltro {
  etiqueta: string;
  onQuitar: () => void;
}

export const ServiciosToolbar = ({
  busqueda,
  resultado,
  hayFiltros = false,
  onLimpiar,
  chips = [],
  children,
  sticky = true,
}: {
  busqueda?: {
    valor: string;
    onCambiar: (v: string) => void;
    placeholder?: string;
    etiqueta?: string;
  };
  /** Contador o resumen de resultados (p. ej. "12 servicios"). */
  resultado?: React.ReactNode;
  hayFiltros?: boolean;
  onLimpiar?: () => void;
  /** Chips de los filtros que están activos. */
  chips?: ChipFiltro[];
  /** Controles de filtro adicionales. */
  children?: React.ReactNode;
  sticky?: boolean;
}) => (
  <div
    className={cn(
      "z-10 -mx-4 border-b bg-background/90 px-4 py-2.5 backdrop-blur md:-mx-6 md:px-6",
      sticky ? "sticky top-28" : "static",
    )}
  >
    <div className="flex flex-wrap items-center gap-2">
      {busqueda && (
        <div className="relative min-w-48 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={busqueda.valor}
            onChange={(e) => busqueda.onCambiar(e.target.value)}
            placeholder={busqueda.placeholder ?? "Buscar…"}
            aria-label={busqueda.etiqueta ?? "Buscar"}
            className="h-10 pl-9 pr-9"
          />
          {busqueda.valor && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 h-7 w-7 -translate-y-1/2"
              onClick={() => busqueda.onCambiar("")}
              aria-label="Limpiar búsqueda"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      )}
      {children}
      {(resultado || (hayFiltros && onLimpiar)) && (
        <div className="ml-auto flex items-center gap-2">
          {resultado && (
            <span className="whitespace-nowrap text-sm tabular-nums text-muted-foreground">
              {resultado}
            </span>
          )}
          {hayFiltros && onLimpiar && (
            <Button variant="ghost" size="sm" onClick={onLimpiar}>
              <X className="mr-1.5 h-4 w-4" aria-hidden />
              Limpiar filtros
            </Button>
          )}
        </div>
      )}
    </div>
    {chips.length > 0 && (
      <ul className="mt-2 flex flex-wrap items-center gap-1.5">
        {chips.map((chip) => (
          <li key={chip.etiqueta}>
            <button
              type="button"
              onClick={chip.onQuitar}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {chip.etiqueta}
              <X className="h-3 w-3" aria-hidden />
              <span className="sr-only">Quitar filtro</span>
            </button>
          </li>
        ))}
      </ul>
    )}
  </div>
);

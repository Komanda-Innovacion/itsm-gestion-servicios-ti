/**
 * Estado vacío del módulo de Servicios.
 *
 * Sustituye a los textos sueltos dentro de tablas ("No hay suscripciones
 * registradas con los filtros actuales.") por un estado que explica qué falta
 * y ofrece la acción que lo resuelve.
 */
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export const ServiciosVacio = ({
  icon: Icon,
  titulo,
  descripcion,
  accion,
  className,
}: {
  icon?: LucideIcon;
  titulo: string;
  descripcion?: string;
  accion?: React.ReactNode;
  className?: string;
}) => (
  <div
    className={cn(
      "flex flex-col items-center gap-3 px-6 py-12 text-center",
      className,
    )}
  >
    {Icon && (
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted">
        <Icon className="h-5 w-5 text-muted-foreground" aria-hidden />
      </span>
    )}
    <div className="space-y-1">
      <p className="font-medium">{titulo}</p>
      {descripcion && (
        <p className="mx-auto max-w-sm text-sm text-muted-foreground">{descripcion}</p>
      )}
    </div>
    {accion}
  </div>
);

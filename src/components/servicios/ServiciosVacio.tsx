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
      "flex flex-col items-center gap-3 px-6 py-12 text-center text-slate-400",
      className,
    )}
  >
    {Icon && (
      <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.06] bg-white/[0.04]">
        <Icon className="h-5 w-5 text-slate-400" aria-hidden />
      </span>
    )}
    <div className="space-y-1">
      <p className="font-medium text-slate-100">{titulo}</p>
      {descripcion && (
        <p className="type-meta mx-auto max-w-sm text-slate-400">{descripcion}</p>
      )}
    </div>
    {accion}
  </div>
);

/**
 * Indicadores de vencimiento del módulo de Servicios.
 *
 * El chip traduce "días restantes" a un color y un punto de estado: la fecha
 * sola no dice si hay que actuar hoy o dentro de tres meses.
 */
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { diasEntre } from "@/services/subscriptionLogic";
import {
  etiquetaUrgencia,
  nivelUrgencia,
  PUNTO_URGENCIA,
  textoUrgencia,
  TINTE_URGENCIA,
} from "./servicios-tokens";

/** Días restantes desde `hoy` (YYYY-MM-DD) hasta `fecha`; null si no hay fecha. */
export function diasRestantes(hoy: string, fecha?: string | null): number | null {
  if (!fecha) return null;
  return diasEntre(hoy, fecha.slice(0, 10));
}

/** Chip de urgencia: "hoy", "12 d", "−3 d" (compacto) o la frase completa. */
export const VencimientoChip = ({
  hoy,
  fecha,
  variante = "compacto",
  className,
}: {
  hoy: string;
  fecha?: string | null;
  variante?: "compacto" | "completo";
  className?: string;
}) => {
  const dias = diasRestantes(hoy, fecha);
  const nivel = nivelUrgencia(dias);
  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 whitespace-nowrap font-medium tabular-nums",
        TINTE_URGENCIA[nivel],
        className,
      )}
      title={textoUrgencia(dias)}
    >
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", PUNTO_URGENCIA[nivel])} aria-hidden />
      {variante === "completo" ? textoUrgencia(dias) : etiquetaUrgencia(dias)}
    </Badge>
  );
};

/** Fecha de vencimiento con su chip de urgencia al lado. */
export const FechaVencimiento = ({
  hoy,
  fecha,
  className,
}: {
  hoy: string;
  fecha?: string | null;
  className?: string;
}) => {
  if (!fecha) return <span className={cn("text-muted-foreground", className)}>Sin fecha</span>;
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <span className="whitespace-nowrap text-sm tabular-nums">
        {format(new Date(`${fecha.slice(0, 10)}T12:00:00`), "d MMM yyyy", { locale: es })}
      </span>
      <VencimientoChip hoy={hoy} fecha={fecha} />
    </div>
  );
};

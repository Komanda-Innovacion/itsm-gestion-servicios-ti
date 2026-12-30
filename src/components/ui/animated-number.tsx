/**
 * Número animado con NumberFlow.
 *
 * Los dígitos ruedan de forma independiente y los símbolos (moneda, signo,
 * separadores) se mantienen alineados. Respeta `prefers-reduced-motion`
 * (NumberFlow salta directo al valor final) y usa la curva `outExpo`
 * compartida con el resto de la aplicación.
 */
import NumberFlow, { type Format } from "@number-flow/react";
import { duration, easingCss } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface AnimatedNumberProps {
  value: number;
  /** Prefijo estático, p. ej. "$". */
  prefix?: string;
  /** Sufijo estático, p. ej. "%". */
  suffix?: string;
  /** Opciones de formato Intl.NumberFormat (agrupación, decimales, etc.). */
  format?: Format;
  /** Locale para separadores; por defecto es-MX. */
  locales?: string;
  className?: string;
}

export function AnimatedNumber({
  value,
  prefix,
  suffix,
  format,
  locales = "es-MX",
  className,
}: AnimatedNumberProps) {
  return (
    <NumberFlow
      className={cn("tabular-nums", className)}
      value={value}
      prefix={prefix}
      suffix={suffix}
      format={format}
      locales={locales}
      transformTiming={{ duration: duration.kpi, easing: easingCss.outExpo }}
      spinTiming={{ duration: duration.kpi, easing: easingCss.outExpo }}
      opacityTiming={{ duration: duration.base, easing: easingCss.outExpo }}
      respectMotionPreference
    />
  );
}

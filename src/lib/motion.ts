/**
 * Tokens de movimiento del ITSM.
 *
 * Las curvas se definen una sola vez con `bezier-easing` (dos puntos de
 * control, mismo modelo que `cubic-bezier()` de CSS) y se reutilizan en:
 *  - Framer Motion / Motion: pasando la función directamente como `ease`.
 *  - NumberFlow: usando la representación CSS (`easingCss`).
 *  - CSS/Tailwind: mediante las variables `--ease-*` declaradas en `index.css`.
 *
 * Criterio de diseño: operativo y sobrio. Salida rápida (out-expo) para
 * entradas y cambios de estado; `out-back` solo para microfeedback (copiar,
 * interruptores) y nunca para desplazamientos grandes.
 */
import BezierEasing from "bezier-easing";

/** Curvas de aceleración como funciones `(t: number) => number`. */
export const easing = {
  /** Salida muy rápida y cola larga: entradas de paneles y KPIs. */
  outExpo: BezierEasing(0.16, 1, 0.3, 1),
  /** Salida rápida con frenado más corto: cambios de layout y hover. */
  outQuint: BezierEasing(0.22, 1, 0.36, 1),
  /** Entrada/salida simétrica para transiciones de estado. */
  inOutExpo: BezierEasing(0.87, 0, 0.13, 1),
  /** Entrada/salida suave para opacidad y progreso. */
  inOutSoft: BezierEasing(0.65, 0, 0.35, 1),
  /** Rebote leve: microfeedback (copiar, switch, insignias). */
  outBack: BezierEasing(0.34, 1.56, 0.64, 1),
} as const;

/** Mismas curvas en sintaxis CSS para NumberFlow y estilos. */
export const easingCss = {
  outExpo: "cubic-bezier(0.16, 1, 0.3, 1)",
  outQuint: "cubic-bezier(0.22, 1, 0.36, 1)",
  inOutExpo: "cubic-bezier(0.87, 0, 0.13, 1)",
  inOutSoft: "cubic-bezier(0.65, 0, 0.35, 1)",
  outBack: "cubic-bezier(0.34, 1.56, 0.64, 1)",
} as const;

/** Duraciones en milisegundos. */
export const duration = {
  instant: 120,
  fast: 180,
  base: 260,
  slow: 420,
  /** Contadores KPI y crecimiento de barras: dentro del rango 450–600 ms. */
  kpi: 520,
} as const;

/** Configuración compartida para el crecimiento de gráficas Recharts. */
export const chartAnimation = {
  duration: 520,
  easing: "ease-out",
  begin: 0,
} as const;

/**
 * Configuraciones de resorte para Motion.
 * `snappy`: controles y cambios de layout.
 * `gentle`: tarjetas y superficies.
 * `bouncy`: microfeedback (interruptores, iconos).
 */
export const spring = {
  snappy: { type: "spring", stiffness: 520, damping: 34, mass: 0.7 },
  gentle: { type: "spring", stiffness: 280, damping: 28, mass: 0.9 },
  bouncy: { type: "spring", stiffness: 440, damping: 16, mass: 0.8 },
} as const;

/** Duración y curva recomendadas para entradas escalonadas. */
export const enterTransition = {
  duration: duration.slow / 1000,
  ease: easing.outExpo,
} as const;

/** Desfase entre elementos hermanos (segundos). */
export const staggerStep = 0.055;

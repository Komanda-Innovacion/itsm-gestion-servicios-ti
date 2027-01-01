/**
 * Tokens visuales del módulo de Servicios.
 *
 * - Tintes semánticos dark-safe: los badges se leen igual en claro y en oscuro
 *   (antes el módulo usaba colores fijos `bg-*-100 text-*-800`, que rompían en
 *   modo oscuro).
 * - Modelo de urgencia: una sola fuente de verdad para "cuánto falta" y su color.
 */

export const TINTE = {
  ok: "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
  aviso: "border-amber-500/20 bg-amber-500/10 text-amber-300",
  critico: "border-orange-500/20 bg-orange-500/10 text-orange-300",
  peligro: "border-rose-500/20 bg-rose-500/10 text-rose-300",
  info: "border-sky-500/20 bg-sky-500/10 text-sky-300",
  violeta: "border-violet-500/20 bg-violet-500/10 text-violet-300",
  neutro: "border-white/10 bg-white/[0.06] text-slate-300",
} as const;

export type Tinte = keyof typeof TINTE;

/** Color del punto de estado (mismo lenguaje visual que los badges). */
export const PUNTO = {
  ok: "bg-emerald-400",
  aviso: "bg-amber-400",
  critico: "bg-orange-400",
  peligro: "bg-rose-400",
  info: "bg-sky-400",
  violeta: "bg-violet-400",
  neutro: "bg-slate-400",
} as const;

export type Punto = keyof typeof PUNTO;

// ---------------------------------------------------------------------------
// Urgencia (vencimientos)
// ---------------------------------------------------------------------------

/** Dentro de este plazo el vencimiento se considera crítico. */
export const UMBRAL_CRITICO_DIAS = 7;
/** Dentro de este plazo el vencimiento se considera próximo. */
export const UMBRAL_PROXIMO_DIAS = 30;

export type NivelUrgencia = "vencido" | "critico" | "proximo" | "vigente" | "sin_fecha";

export const TINTE_URGENCIA: Record<NivelUrgencia, string> = {
  vencido: TINTE.peligro,
  critico: TINTE.critico,
  proximo: TINTE.aviso,
  vigente: TINTE.ok,
  sin_fecha: TINTE.neutro,
};

export const PUNTO_URGENCIA: Record<NivelUrgencia, string> = {
  vencido: PUNTO.peligro,
  critico: PUNTO.critico,
  proximo: PUNTO.aviso,
  vigente: PUNTO.ok,
  sin_fecha: PUNTO.neutro,
};

/** Traduce días restantes (respecto a hoy en la zona del módulo) a un nivel. */
export function nivelUrgencia(dias: number | null | undefined): NivelUrgencia {
  if (dias === null || dias === undefined || Number.isNaN(dias)) return "sin_fecha";
  if (dias < 0) return "vencido";
  if (dias <= UMBRAL_CRITICO_DIAS) return "critico";
  if (dias <= UMBRAL_PROXIMO_DIAS) return "proximo";
  return "vigente";
}

/** Texto corto de urgencia: "Vencido hace 3 días" · "Vence en 12 días". */
export function textoUrgencia(dias: number | null | undefined): string {
  if (dias === null || dias === undefined || Number.isNaN(dias)) return "Sin fecha";
  if (dias < 0) {
    const n = Math.abs(dias);
    return `Vencido hace ${n} ${n === 1 ? "día" : "días"}`;
  }
  if (dias === 0) return "Vence hoy";
  return `Vence en ${dias} ${dias === 1 ? "día" : "días"}`;
}

/** Etiqueta compacta para chips: "3 d", "hoy", "12 d". */
export function etiquetaUrgencia(dias: number | null | undefined): string {
  if (dias === null || dias === undefined || Number.isNaN(dias)) return "Sin fecha";
  if (dias < 0) return `−${Math.abs(dias)} d`;
  if (dias === 0) return "hoy";
  return `${dias} d`;
}

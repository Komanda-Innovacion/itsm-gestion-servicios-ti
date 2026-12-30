import type { Format } from "@number-flow/react";

export interface ParsedAnimatedValue {
  value: number;
  prefix?: string;
  suffix?: string;
  format: Format;
}

/**
 * Convierte un valor mixto (`number` o texto tipo "$1,234.50") en las props
 * que espera `AnimatedNumber`, conservando símbolo y decimales visibles.
 * Devuelve `null` si el texto no contiene un número representable.
 */
export function parseAnimatedValue(input: string | number): ParsedAnimatedValue | null {
  if (typeof input === "number") {
    return Number.isFinite(input)
      ? { value: input, format: { maximumFractionDigits: 0, useGrouping: true } }
      : null;
  }

  const trimmed = input.trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^([^\d-]*)(-?[\d.,]+)(.*)$/);
  if (!match) return null;

  const [, prefix, numericText, suffix] = match;
  const normalized = numericText.replace(/,/g, "");
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) return null;

  const decimals = numericText.includes(".")
    ? Math.min(normalized.split(".")[1]?.length ?? 0, 2)
    : 0;

  return {
    value: numeric,
    prefix: prefix || undefined,
    suffix: suffix || undefined,
    format: {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: true,
    },
  };
}

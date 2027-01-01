/**
 * vault-tokens — Tokens visuales y helpers de presentación del módulo Bóveda.
 * Solo presentación: ninguna función aquí toca secretos ni criptografía.
 */
import { VAULT_CATEGORIES } from "@/types/vault";
import type { VaultCategory } from "@/types/vault";

export function categoryLabel(category: string): string {
  return VAULT_CATEGORIES.find((c) => c.value === category)?.label ?? category;
}

/** Días restantes hasta el vencimiento (null si no vence). */
export function daysUntilExpiry(expiresAt: string | null, now: Date = new Date()): number | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now.getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

type ExpiryTone = "expired" | "expiring" | "ok" | "none";

export function expiryTone(daysLeft: number | null): ExpiryTone {
  if (daysLeft === null) return "none";
  if (daysLeft < 0) return "expired";
  if (daysLeft <= 30) return "expiring";
  return "ok";
}

export function expiryBadgeClass(daysLeft: number | null): string {
  switch (expiryTone(daysLeft)) {
    case "expired":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
    case "expiring":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    default:
      return "";
  }
}

export function expiryText(daysLeft: number | null): string | null {
  if (daysLeft === null) return null;
  if (daysLeft < 0) return "Vencido";
  if (daysLeft === 0) return "Vence hoy";
  if (daysLeft <= 30) return `Vence en ${daysLeft} d`;
  return null;
}

/** Iniciales para avatares a partir de nombre o correo. */
export function initialsOf(
  name: string | null | undefined,
  email: string | null | undefined,
): string {
  const source = (name ?? "").trim() || (email ?? "").trim();
  if (!source) return "??";
  if (source.includes("@")) {
    const local = source.split("@")[0];
    const parts = local.split(/[._-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return local.slice(0, 2).toUpperCase();
  }
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export interface StrengthInfo {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  textClass: string;
}

/** Medidor de fortaleza local (orientativo, no sustituye política del servidor). */
export function passwordStrength(password: string): StrengthInfo {
  if (!password) {
    return {
      score: 0,
      label: "Sin contraseña",
      barClass: "bg-muted",
      textClass: "text-muted-foreground",
    };
  }
  let score = 0;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z\d]/.test(password)) score += 1;
  const clamped = Math.min(score, 4) as StrengthInfo["score"];
  switch (clamped) {
    case 4:
      return {
        score: 4,
        label: "Muy fuerte",
        barClass: "bg-emerald-500",
        textClass: "text-emerald-600 dark:text-emerald-400",
      };
    case 3:
      return {
        score: 3,
        label: "Fuerte",
        barClass: "bg-indigo-500",
        textClass: "text-indigo-400",
      };
    case 2:
      return {
        score: 2,
        label: "Aceptable",
        barClass: "bg-amber-500",
        textClass: "text-amber-700 dark:text-amber-400",
      };
    case 1:
      return {
        score: 1,
        label: "Débil",
        barClass: "bg-orange-500",
        textClass: "text-orange-600 dark:text-orange-400",
      };
    default:
      return {
        score: 0,
        label: "Muy débil",
        barClass: "bg-destructive",
        textClass: "text-destructive",
      };
  }
}

/** Verifica que la categoría sea un valor conocido (defensa para datos legacy). */
export function isVaultCategory(value: string): value is VaultCategory {
  return VAULT_CATEGORIES.some((c) => c.value === value);
}

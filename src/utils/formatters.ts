// Función para formatear valores de moneda
export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(value);
};
import { formatInTimezone } from "@/config/timezone";

// Función para formatear fechas
export const formatDate = (date: string): string => {
  return formatInTimezone(date);
};

// Función para formatear tamaños de archivo
export const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 Bytes";

  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + " " + sizes[i];
};

/**
 * Normaliza un título a formato oración: primera letra en mayúscula y resto
 * en minúsculas cuando el origen viene todo en mayúsculas (p. ej. asuntos de correo).
 * Conserva la grafía de palabras con mayúsculas mixtas (VPN, WhatsApp, siglas).
 */
export const formatSentenceCase = (value: string | null | undefined): string => {
  const clean = (value ?? "").trim().replace(/\s+/g, " ");
  if (!clean) return "";

  const letters = clean.replace(/[^\p{L}]/gu, "");
  const isAllCaps =
    letters.length > 1 && letters === letters.toLocaleUpperCase("es-MX");
  const normalized = isAllCaps ? clean.toLocaleLowerCase("es-MX") : clean;
  return normalized.charAt(0).toLocaleUpperCase("es-MX") + normalized.slice(1);
};

/**
 * Tiempo relativo corto en español: "hace 5m", "hace 24h", "hace 1d".
 * Evita las etiquetas largas de date-fns en tablas compactas.
 */
export const formatShortRelativeTime = (value: string | Date | null | undefined): string => {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const diffMs = Date.now() - date.getTime();
  const isFuture = diffMs < 0;
  const absMs = Math.abs(diffMs);
  const minutes = Math.floor(absMs / 60_000);

  if (minutes < 1) return isFuture ? "en un momento" : "hace instantes";

  let amount: number;
  let unit: string;
  if (minutes < 60) {
    amount = minutes;
    unit = "m";
  } else if (minutes <= 24 * 60) {
    amount = Math.floor(minutes / 60);
    unit = "h";
  } else if (minutes < 30 * 24 * 60) {
    amount = Math.floor(minutes / (24 * 60));
    unit = "d";
  } else if (minutes < 365 * 24 * 60) {
    amount = Math.floor(minutes / (30 * 24 * 60));
    unit = "mes";
  } else {
    amount = Math.floor(minutes / (365 * 24 * 60));
    unit = "a";
  }

  return isFuture ? `en ${amount}${unit}` : `hace ${amount}${unit}`;
};

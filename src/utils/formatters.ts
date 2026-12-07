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

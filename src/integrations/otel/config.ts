/**
 * Configuración de la instrumentación de OpenTelemetry del frontend.
 *
 * Todo se controla por variables de entorno con prefijo `VITE_OTEL_` para
 * poder activarlo, apagarlo o ajustarlo por entorno sin tocar el código.
 */

/** Umbral por defecto (ms) a partir del cual una petición se considera lenta. */
export const UMBRAL_LENTO_POR_DEFECTO_MS = 2000;

/** Tamaño máximo del buffer en memoria con las peticiones lentas recientes. */
export const TAMANO_BUFFER_POR_DEFECTO = 100;

export interface ConfiguracionTelemetria {
  /** Si la instrumentación está activa. */
  enabled: boolean;
  /** Nombre del servicio reportado en el recurso de las trazas. */
  serviceName: string;
  /** Versión del servicio (informativa en el recurso de la traza). */
  serviceVersion: string;
  /** Entorno de despliegue (development, production, ...). */
  environment: string;
  /** Umbral en ms para considerar una petición lenta. */
  slowThresholdMs: number;
  /** Ratio de muestreo (0 a 1) para el exportador OTLP. */
  samplingRatio: number;
  /** URL completa del endpoint OTLP de trazas, si está configurado. */
  otlpTracesUrl?: string;
  /** Si las peticiones lentas se guardan en Supabase. */
  persist: boolean;
  /** Tamaño máximo del buffer en memoria. */
  maxBufferSize: number;
}

function leerBooleano(valor: string | undefined, porDefecto: boolean): boolean {
  if (valor === undefined || valor.trim() === "") return porDefecto;
  const normalizado = valor.trim().toLowerCase();
  if (normalizado === "true" || normalizado === "1" || normalizado === "yes") return true;
  if (normalizado === "false" || normalizado === "0" || normalizado === "no") return false;
  return porDefecto;
}

function leerNumero(valor: string | undefined, porDefecto: number): number {
  if (valor === undefined || valor.trim() === "") return porDefecto;
  const parsed = Number(valor);
  return Number.isFinite(parsed) ? parsed : porDefecto;
}

/**
 * Normaliza el endpoint OTLP base a la URL final de trazas.
 * Acepta tanto `https://host:4318` como `https://host:4318/v1/traces`.
 */
export function resolverUrlTracesOtlp(endpoint: string | undefined): string | undefined {
  if (!endpoint || endpoint.trim() === "") return undefined;
  const base = endpoint.trim().replace(/\/+$/, "");
  if (base.endsWith("/v1/traces")) return base;
  return `${base}/v1/traces`;
}

export function obtenerConfiguracionTelemetria(): ConfiguracionTelemetria {
  const env = import.meta.env;

  return {
    enabled: leerBooleano(env.VITE_OTEL_ENABLED, true),
    serviceName: env.VITE_OTEL_SERVICE_NAME?.trim() || "itsm-frontend",
    serviceVersion: env.VITE_APP_VERSION?.trim() || import.meta.env.MODE || "dev",
    environment: import.meta.env.MODE || "development",
    slowThresholdMs: Math.max(
      100,
      leerNumero(env.VITE_OTEL_SLOW_THRESHOLD_MS, UMBRAL_LENTO_POR_DEFECTO_MS),
    ),
    samplingRatio: Math.min(1, Math.max(0, leerNumero(env.VITE_OTEL_SAMPLING_RATIO, 1))),
    otlpTracesUrl: resolverUrlTracesOtlp(env.VITE_OTEL_EXPORTER_OTLP_ENDPOINT),
    persist: leerBooleano(env.VITE_OTEL_PERSIST, true),
    maxBufferSize: TAMANO_BUFFER_POR_DEFECTO,
  };
}

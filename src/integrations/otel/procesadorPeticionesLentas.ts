/**
 * SpanProcessor que detecta las peticiones lentas y las registra.
 *
 * OpenTelemetry instrumenta automáticamente `fetch`; cada petición genera un
 * span de tipo cliente. Este processor mira la duración al cerrar el span y,
 * si supera el umbral configurado, guarda el evento en el buffer en memoria y
 * lo persiste en Supabase para el dashboard de monitoreo.
 */

import { SpanKind, type Attributes } from "@opentelemetry/api";
import { hrTimeToMilliseconds } from "@opentelemetry/core";
import type { ReadableSpan, SpanProcessor } from "@opentelemetry/sdk-trace";
import {
  crearEventoLento,
  registrarEventoLento,
  type EventoPeticionLenta,
} from "./storePeticionesLentas";
import { describirOperacion, esTelemetriaTercera } from "./operacion";

/** Atributos que usa la instrumentación de fetch/XHR. */
const ATTR_HTTP_METHOD = "http.method";
const ATTR_HTTP_URL = "http.url";
const ATTR_HTTP_STATUS_CODE = "http.status_code";
const ATTR_HTTP_REQUEST_METHOD = "http.request.method";
const ATTR_HTTP_RESPONSE_STATUS_CODE = "http.response.status_code";
const ATTR_URL_FULL = "url.full";

/** Marca los spans internos para no registrarlos (evita recursión). */
const ATTR_INTERNO = "app.telemetria.interna";

export interface OpcionesProcesadorLento {
  /** Umbral en ms a partir del cual la petición se considera lenta. */
  umbralMs: number;
  /** Si se deben persistir los eventos en Supabase. */
  persistir: boolean;
}

/** Extrae la URL de la petición desde los atributos del span. */
function extraerUrl(atributos: Attributes): string | undefined {
  const url =
    atributos[ATTR_HTTP_URL] ??
    atributos[ATTR_URL_FULL] ??
    (atributos["http.target"] as string | undefined);
  return typeof url === "string" ? url : undefined;
}

function extraerMetodo(atributos: Attributes): string | undefined {
  const metodo = atributos[ATTR_HTTP_METHOD] ?? atributos[ATTR_HTTP_REQUEST_METHOD];
  return typeof metodo === "string" ? metodo : undefined;
}

function extraerCodigo(atributos: Attributes): number | undefined {
  const codigo = atributos[ATTR_HTTP_STATUS_CODE] ?? atributos[ATTR_HTTP_RESPONSE_STATUS_CODE];
  if (typeof codigo === "number") return codigo;
  if (typeof codigo === "string") {
    const parsed = Number(codigo);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

/** Convierte los atributos del span en un objeto JSON serializable. */
function atributosSerializables(atributos: Attributes): Record<string, unknown> {
  const resultado: Record<string, unknown> = {};
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === undefined || valor === null) continue;
    if (
      typeof valor === "string" ||
      typeof valor === "number" ||
      typeof valor === "boolean" ||
      Array.isArray(valor)
    ) {
      resultado[clave] = valor;
    }
  }
  return resultado;
}

export class ProcesadorPeticionesLentas implements SpanProcessor {
  private readonly opciones: OpcionesProcesadorLento;

  constructor(opciones: OpcionesProcesadorLento) {
    this.opciones = opciones;
  }

  onStart(): void {
    // No se necesita en el inicio: la latencia sólo se conoce al cerrar.
  }

  onEnd(span: ReadableSpan): void {
    try {
      // Sólo interesan las peticiones salientes (cliente), no los spans
      // internos del SDK ni los de servidor.
      if (span.kind !== SpanKind.CLIENT) return;
      if (span.attributes[ATTR_INTERNO]) return;

      const duracionMs = hrTimeToMilliseconds(span.duration);
      if (!Number.isFinite(duracionMs) || duracionMs < this.opciones.umbralMs) return;

      const url = extraerUrl(span.attributes);
      if (!url) return;
      if (esTelemetriaTercera(url)) return;

      const descripcion = describirOperacion(url);
      const contexto = span.spanContext();

      const evento: EventoPeticionLenta = crearEventoLento({
        traceId: contexto.traceId,
        spanId: contexto.spanId,
        operation: descripcion.operation,
        origen: "frontend",
        httpMethod: extraerMetodo(span.attributes),
        httpUrl: url.length > 500 ? `${url.slice(0, 500)}…` : url,
        httpStatusCode: extraerCodigo(span.attributes),
        durationMs: Math.round(duracionMs),
        thresholdMs: this.opciones.umbralMs,
        ruta: typeof window !== "undefined" ? window.location.pathname : undefined,
        userAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
        attributes: atributosSerializables(span.attributes),
      });

      registrarEventoLento(evento);

      if (this.opciones.persistir) {
        // Importación diferida a propósito: el servicio usa el cliente de
        // Supabase, que captura la referencia global de `fetch` al crearse.
        // Si este módulo lo importara de forma estática, el cliente se
        // construiría ANTES de que OpenTelemetry parchease `fetch` y sus
        // peticiones no quedarían instrumentadas.
        void import("@/services/slowRequestService")
          .then(({ registrarPeticionLenta }) =>
            registrarPeticionLenta({
              traceId: evento.traceId,
              spanId: evento.spanId,
              operation: evento.operation,
              source: evento.origen,
              httpMethod: evento.httpMethod,
              httpUrl: evento.httpUrl,
              httpStatusCode: evento.httpStatusCode,
              durationMs: evento.durationMs,
              thresholdMs: evento.thresholdMs,
              route: evento.ruta,
              userAgent: evento.userAgent,
              attributes: evento.attributes,
            }),
          )
          .catch(() => {
            // La persistencia es best-effort: nunca debe romper la app.
          });
      }
    } catch {
      // La telemetría nunca debe romper la aplicación.
    }
  }

  async shutdown(): Promise<void> {
    // No hay recursos que liberar.
  }

  async forceFlush(): Promise<void> {
    // Los eventos se persisten de forma asíncrona e independiente.
  }
}

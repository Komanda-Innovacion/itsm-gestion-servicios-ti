/**
 * Inicialización de OpenTelemetry en el navegador.
 *
 * Qué hace:
 *  1. Registra el `TracerProvider` global con el recurso del servicio.
 *  2. Instrumenta `fetch` de forma automática, de modo que cada petición HTTP
 *     (Supabase REST/RPC, Auth, Storage y Edge Functions) genera una traza.
 *     La aplicación no usa `XMLHttpRequest`, por eso no se instrumenta.
 *  3. Añade el procesador que detecta las peticiones lentas y las persiste.
 *  4. Si se configura `VITE_OTEL_EXPORTER_OTLP_ENDPOINT`, exporta las trazas
 *     a un collector OTLP (Jaeger, Tempo, OpenTelemetry Collector, ...).
 */

import { context, trace } from "@opentelemetry/api";
import {
  BatchSpanProcessor,
  ParentBasedSampler,
  StackContextManager,
  TraceIdRatioBasedSampler,
  TracerProvider,
} from "@opentelemetry/sdk-trace";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { registerInstrumentations } from "@opentelemetry/instrumentation";
import { FetchInstrumentation } from "@opentelemetry/instrumentation-fetch";
import { obtenerConfiguracionTelemetria, type ConfiguracionTelemetria } from "./config";
import { ProcesadorPeticionesLentas } from "./procesadorPeticionesLentas";
import { ProcesadorDelegado } from "./procesadorDelegado";

/**
 * URLs que no se instrumentan. La tabla de telemetría queda fuera para evitar
 * que el propio guardado de una petición lenta genere otra traza (y una
 * recursión infinita).
 */
const URLS_IGNORADAS: RegExp[] = [
  /\/rest\/v1\/slow_requests/,
  /userback\.io/i,
  /_vercel\/insights/i,
];

let inicializado = false;
let provider: TracerProvider | null = null;
let configuracion: ConfiguracionTelemetria | null = null;

/**
 * Arranca la instrumentación. Es idempotente: llamarla varias veces no
 * duplica la instrumentación de `fetch`.
 */
export function iniciarTelemetria(): ConfiguracionTelemetria | null {
  if (inicializado) return configuracion;

  const config = obtenerConfiguracionTelemetria();
  configuracion = config;

  if (!config.enabled) {
    inicializado = true;
    return config;
  }

  try {
    const recurso = resourceFromAttributes({
      "service.name": config.serviceName,
      "service.version": config.serviceVersion,
      "deployment.environment": config.environment,
    });

    const delegado = new ProcesadorDelegado();
    delegado.agregar(
      new ProcesadorPeticionesLentas({
        umbralMs: config.slowThresholdMs,
        persistir: config.persist,
      }),
    );

    provider = new TracerProvider({
      resource: recurso,
      spanProcessors: [delegado],
      sampler:
        config.samplingRatio >= 1
          ? undefined
          : new ParentBasedSampler({
              root: new TraceIdRatioBasedSampler(config.samplingRatio),
            }),
    });

    // Gestor de contexto: permite que los spans anidados (por ejemplo, una
    // llamada a Supabase dentro de una operación de la app) se encadenen.
    context.setGlobalContextManager(new StackContextManager().enable());
    trace.setGlobalTracerProvider(provider);

    registerInstrumentations({
      tracerProvider: provider,
      instrumentations: [
        new FetchInstrumentation({
          ignoreUrls: URLS_IGNORADAS,
          propagateTraceHeaderCorsUrls: [],
        }),
      ],
    });

    // El exportador OTLP se carga de forma diferida: sólo se descarga si hay
    // un collector configurado, así el bundle principal no lo incluye.
    if (config.otlpTracesUrl) {
      void registrarExportadorOtlp(delegado, config.otlpTracesUrl);
    }

    inicializado = true;
    return config;
  } catch {
    // Si OpenTelemetry no puede iniciar, la app sigue funcionando sin telemetría.
    inicializado = true;
    return config;
  }
}

/**
 * Carga diferida del exportador OTLP y lo engancha al processor delegado.
 *
 * Sólo el exportador se carga en diferido: es la parte pesada (serializador
 * OTLP y transformador de trazas) y no hace falta si no hay collector. El
 * `BatchSpanProcessor` ya está en el chunk principal junto al `TracerProvider`.
 */
async function registrarExportadorOtlp(
  delegado: ProcesadorDelegado,
  url: string,
): Promise<void> {
  try {
    const { OTLPTraceExporter } = await import("@opentelemetry/exporter-trace-otlp-http");

    delegado.agregar(
      new BatchSpanProcessor({
        exporter: new OTLPTraceExporter({ url }),
      }),
    );
  } catch {
    // Sin collector no hay exportación OTLP: el resto de la telemetría
    // (detección de peticiones lentas) sigue funcionando.
  }
}

/** Devuelve la configuración activa de la telemetría. */
export function obtenerConfigTelemetria(): ConfiguracionTelemetria {
  if (!configuracion) configuracion = obtenerConfiguracionTelemetria();
  return configuracion;
}

/** Devuelve un tracer del SDK global para spans manuales. */
export function obtenerTracer(nombre = "itsm-app") {
  return trace.getTracer(nombre, obtenerConfigTelemetria().serviceVersion);
}

/** Cierra el provider (útil en pruebas y al descargar la página). */
export async function cerrarTelemetria(): Promise<void> {
  if (!provider) return;
  try {
    await provider.shutdown();
  } catch {
    // Ignorado: el cierre nunca debe propagar errores.
  } finally {
    provider = null;
    inicializado = false;
  }
}

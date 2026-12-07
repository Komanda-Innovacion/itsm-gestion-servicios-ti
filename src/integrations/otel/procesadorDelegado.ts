/**
 * Procesador de spans que delega en una lista de procesadores que puede
 * crecer en tiempo de ejecución.
 *
 * Se usa para registrar el exportador OTLP de forma diferida: el SDK exige
 * conocer los processors al construir el `TracerProvider`, pero el paquete del
 * exportador sólo hace falta cuando hay un collector configurado. Así el
 * bundle principal no carga código que casi nadie usa.
 */

import type { ReadableSpan, Span, SpanProcessor } from "@opentelemetry/sdk-trace";
import type { Context } from "@opentelemetry/api";

export class ProcesadorDelegado implements SpanProcessor {
  private readonly processors: SpanProcessor[] = [];

  agregar(processor: SpanProcessor): void {
    this.processors.push(processor);
  }

  onStart(span: Span, parentContext: Context): void {
    for (const processor of this.processors) {
      processor.onStart(span, parentContext);
    }
  }

  onEnd(span: ReadableSpan): void {
    for (const processor of this.processors) {
      processor.onEnd(span);
    }
  }

  async shutdown(): Promise<void> {
    await Promise.all(this.processors.map((processor) => processor.shutdown()));
  }

  async forceFlush(): Promise<void> {
    await Promise.all(this.processors.map((processor) => processor.forceFlush()));
  }
}

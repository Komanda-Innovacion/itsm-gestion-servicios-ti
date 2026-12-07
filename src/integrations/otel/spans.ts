/**
 * Helpers para crear spans manuales de OpenTelemetry.
 *
 * La instrumentación automática cubre las peticiones HTTP; estos helpers
 * permiten envolver operaciones de dominio (consultas de negocio, trabajos de
 * IA, procesos por lotes) para que aparezcan en la traza con el nombre y los
 * atributos correctos.
 */

import { SpanStatusCode, type Attributes } from "@opentelemetry/api";
import { obtenerTracer } from "./telemetria";

/**
 * Ejecuta `operacion` dentro de un span y devuelve su resultado.
 * Los errores se marcan en el span y se vuelven a lanzar.
 */
export async function conSpan<T>(
  nombre: string,
  atributos: Attributes,
  operacion: (span: { setAttribute: (clave: string, valor: unknown) => void }) => Promise<T>,
  opciones: { tracer?: string } = {},
): Promise<T> {
  const tracer = obtenerTracer(opciones.tracer ?? "itsm-app");
  return tracer.startActiveSpan(nombre, { attributes: atributos }, async (span) => {
    try {
      const resultado = await operacion({
        setAttribute: (clave, valor) => span.setAttribute(clave, valor as never),
      });
      span.setStatus({ code: SpanStatusCode.OK });
      return resultado;
    } catch (error) {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error instanceof Error ? error.message : String(error),
      });
      if (error instanceof Error) span.recordException(error);
      throw error;
    } finally {
      span.end();
    }
  });
}

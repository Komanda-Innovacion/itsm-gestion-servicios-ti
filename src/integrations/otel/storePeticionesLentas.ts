/**
 * Buffer en memoria con las peticiones lentas detectadas en esta sesión.
 *
 * Sirve para dos cosas:
 *  1. Mostrar actividad reciente sin esperar a la base de datos.
 *  2. Notificar en vivo al dashboard de monitoreo cuando el owner lo tiene
 *     abierto (refresco inmediato en lugar de esperar al siguiente polling).
 */

export type OrigenPeticionLenta = "frontend" | "edge_function";

export interface EventoPeticionLenta {
  /** Identificador local del evento (no es el id de la tabla). */
  id: string;
  traceId?: string;
  spanId?: string;
  /** Operación normalizada (tabla, RPC o Edge Function). */
  operation: string;
  origen: OrigenPeticionLenta;
  httpMethod?: string;
  httpUrl?: string;
  httpStatusCode?: number;
  durationMs: number;
  thresholdMs: number;
  /** Ruta de la app donde se originó la petición. */
  ruta?: string;
  userAgent?: string;
  /** Atributos adicionales del span (recursos, versión, ...). */
  attributes?: Record<string, unknown>;
  createdAt: string;
}

type Suscriptor = (evento: EventoPeticionLenta) => void;

const MAX_EVENTOS = 100;

const eventos: EventoPeticionLenta[] = [];
const suscriptores = new Set<Suscriptor>();
let contador = 0;

export function registrarEventoLento(evento: EventoPeticionLenta): void {
  eventos.unshift(evento);
  if (eventos.length > MAX_EVENTOS) eventos.length = MAX_EVENTOS;

  for (const suscriptor of suscriptores) {
    try {
      suscriptor(evento);
    } catch {
      // Un suscriptor con fallo nunca debe romper la instrumentación.
    }
  }
}

export function obtenerEventosLentos(): EventoPeticionLenta[] {
  return [...eventos];
}

/** Vacía el buffer (se usa en pruebas). */
export function limpiarEventosLentos(): void {
  eventos.length = 0;
}

export function suscribirEventosLentos(suscriptor: Suscriptor): () => void {
  suscriptores.add(suscriptor);
  return () => {
    suscriptores.delete(suscriptor);
  };
}

export function crearEventoLento(
  parcial: Omit<EventoPeticionLenta, "id" | "createdAt">,
): EventoPeticionLenta {
  contador += 1;
  return {
    ...parcial,
    id: `local-${contador}-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
}

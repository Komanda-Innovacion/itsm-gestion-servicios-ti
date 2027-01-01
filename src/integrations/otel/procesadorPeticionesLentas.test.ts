/** @vitest-environment jsdom */
import { describe, it, expect, beforeEach } from "vite-plus/test";
import { SpanKind, type Attributes } from "@opentelemetry/api";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { ProcesadorPeticionesLentas } from "./procesadorPeticionesLentas";
import {
  limpiarEventosLentos,
  obtenerEventosLentos,
  suscribirEventosLentos,
} from "./storePeticionesLentas";

const BASE = "https://TU_PROYECTO.supabase.co";

/** Construye un span de cliente con la duración y los atributos indicados. */
function spanSimulado(
  duracionMs: number,
  atributos: Attributes = {},
  kind: SpanKind = SpanKind.CLIENT,
): ReadableSpan {
  const segundos = Math.floor(duracionMs / 1000);
  const nanosegundos = (duracionMs % 1000) * 1_000_000;

  return {
    name: "HTTP GET",
    kind,
    spanContext: () => ({
      traceId: "0123456789abcdef0123456789abcdef",
      spanId: "0123456789abcdef",
      traceFlags: 1,
    }),
    startTime: [0, 0],
    endTime: [segundos, nanosegundos],
    duration: [segundos, nanosegundos],
    ended: true,
    status: { code: 0 },
    attributes: atributos,
    links: [],
    events: [],
    resource: { attributes: {} } as never,
    instrumentationScope: { name: "test" },
    droppedAttributesCount: 0,
    droppedEventsCount: 0,
    droppedLinksCount: 0,
  } as unknown as ReadableSpan;
}

describe("ProcesadorPeticionesLentas", () => {
  beforeEach(() => {
    // El store es un singleton de módulo: se limpia entre pruebas.
    limpiarEventosLentos();
  });

  it("registra las peticiones que superan el umbral", async () => {
    const procesador = new ProcesadorPeticionesLentas({ umbralMs: 1000, persistir: false });

    procesador.onEnd(
      spanSimulado(2500, {
        "http.method": "GET",
        "http.url": `${BASE}/rest/v1/tickets?select=id`,
        "http.status_code": 200,
      }),
    );

    const eventos = obtenerEventosLentos();
    expect(eventos.length).toBeGreaterThan(0);
    const evento = eventos[0];
    expect(evento.operation).toBe("tickets");
    expect(evento.durationMs).toBe(2500);
    expect(evento.thresholdMs).toBe(1000);
    expect(evento.httpStatusCode).toBe(200);
    expect(evento.origen).toBe("frontend");
  });

  it("ignora las peticiones por debajo del umbral", () => {
    const procesador = new ProcesadorPeticionesLentas({ umbralMs: 1000, persistir: false });
    const antes = obtenerEventosLentos().length;

    procesador.onEnd(
      spanSimulado(400, {
        "http.method": "GET",
        "http.url": `${BASE}/rest/v1/tickets`,
      }),
    );

    expect(obtenerEventosLentos().length).toBe(antes);
  });

  it("ignora los spans que no son peticiones de cliente", () => {
    const procesador = new ProcesadorPeticionesLentas({ umbralMs: 1000, persistir: false });
    const antes = obtenerEventosLentos().length;

    procesador.onEnd(
      spanSimulado(5000, { "http.url": `${BASE}/rest/v1/tickets` }, SpanKind.INTERNAL),
    );

    expect(obtenerEventosLentos().length).toBe(antes);
  });

  it("ignora la telemetría de terceros", () => {
    const procesador = new ProcesadorPeticionesLentas({ umbralMs: 1000, persistir: false });
    const antes = obtenerEventosLentos().length;

    procesador.onEnd(
      spanSimulado(4000, {
        "http.method": "POST",
        "http.url": "https://events.userback.io/e/abc",
      }),
    );
    procesador.onEnd(
      spanSimulado(4000, {
        "http.method": "POST",
        "http.url": "https://app.example.com/_vercel/insights/event",
      }),
    );

    expect(obtenerEventosLentos().length).toBe(antes);
  });

  it("notifica a los suscriptores cuando llega un evento", async () => {
    const recibidos: string[] = [];
    const cancelar = suscribirEventosLentos((evento) => recibidos.push(evento.operation));

    const procesador = new ProcesadorPeticionesLentas({ umbralMs: 1000, persistir: false });
    procesador.onEnd(
      spanSimulado(3000, {
        "http.method": "POST",
        "http.url": `${BASE}/rest/v1/rpc/ticket_stats`,
      }),
    );

    cancelar();
    expect(recibidos).toContain("rpc:ticket_stats");
  });
});

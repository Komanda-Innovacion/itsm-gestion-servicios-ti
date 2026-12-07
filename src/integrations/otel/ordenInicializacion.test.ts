/** @vitest-environment jsdom */
import { describe, it, expect, vi, afterEach } from "vite-plus/test";
import { obtenerEventosLentos, limpiarEventosLentos } from "./storePeticionesLentas";

/**
 * El cliente de Supabase captura la referencia global de `fetch` al construirse
 * (`resolveFetch` en `@supabase/supabase-js`). Si el cliente se crea antes de
 * que OpenTelemetry parche `fetch`, las peticiones del cliente no generan
 * trazas. Esta prueba fija ese orden: OpenTelemetry primero, cliente después.
 */
describe("orden de inicialización de OpenTelemetry", () => {
  const fetchOriginal = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = fetchOriginal;
    vi.unstubAllEnvs();
  });

  it("el cliente de Supabase usa el fetch instrumentado", async () => {
    limpiarEventosLentos();
    vi.stubEnv("VITE_OTEL_SLOW_THRESHOLD_MS", "100");

    // jsdom no implementa `PerformanceObserver`, que es la condición que la
    // instrumentación de `fetch` exige para activarse. Se simula para poder
    // reproducir el comportamiento de un navegador real.
    class PerformanceObserverStub {
      observe(): void {}
      disconnect(): void {}
      takeRecords(): [] {
        return [];
      }
    }
    (globalThis as unknown as { PerformanceObserver: unknown }).PerformanceObserver =
      PerformanceObserverStub;

    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      await new Promise((resolve) => setTimeout(resolve, 150));
      return new Response("[]", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    // 1) OpenTelemetry parchea `fetch` (side effect del módulo init).
    await import("./init");

    const fetchParcheado = globalThis.fetch as unknown as { __original?: unknown };
    expect(fetchParcheado.__original).toBeDefined();

    // 2) El cliente de Supabase se crea después, con el `fetch` parcheado.
    const { supabase } = await import("@/integrations/supabase/client");
    await supabase.from("tickets" as never).select("*");

    expect(urls.length).toBeGreaterThan(0);

    // 3) Al cerrar el span, el procesador debe haber registrado la petición.
    //    La instrumentación de `fetch` difiere 300 ms el cierre del span para
    //    que el `PerformanceObserver` recoja las entradas de red, así que
    //    hay que esperar a que el span termine.
    await vi.waitFor(
      () => {
        const operaciones = obtenerEventosLentos().map((evento) => evento.operation);
        expect(operaciones).toContain("tickets");
      },
      { timeout: 3000, interval: 50 },
    );
  });
});

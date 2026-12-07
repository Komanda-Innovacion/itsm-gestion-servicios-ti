/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useDebounce } from "./useDebounce";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
let mounted: boolean;
let emitted: unknown[];

function Harness({ value, delay }: { value: unknown; delay: number }) {
  const debounced = useDebounce(value, delay);

  useEffect(() => {
    emitted.push(debounced);
  }, [debounced]);

  return null;
}

function render(value: unknown, delay: number) {
  act(() => {
    root.render(createElement(Harness, { value, delay }));
  });
}

function ultimoEmitido() {
  return emitted[emitted.length - 1];
}

describe("useDebounce", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement("div");
    root = createRoot(container);
    mounted = true;
    emitted = [];
  });

  afterEach(() => {
    if (mounted) {
      act(() => root.unmount());
    }
    vi.useRealTimers();
  });

  it("devuelve el valor inicial de inmediato", () => {
    render("inicial", 300);
    expect(ultimoEmitido()).toBe("inicial");
  });

  it("conserva el valor anterior antes de cumplirse el retraso", () => {
    render("inicial", 300);
    render("cambiado", 300);
    expect(ultimoEmitido()).toBe("inicial");
  });

  it("actualiza el valor después del retraso", () => {
    render("inicial", 300);
    render("cambiado", 300);

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(ultimoEmitido()).toBe("cambiado");
  });

  it("reinicia el temporizador con cambios consecutivos", () => {
    render("inicial", 300);
    render("primer cambio", 300);

    act(() => {
      vi.advanceTimersByTime(100);
    });

    render("segundo cambio", 300);

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(ultimoEmitido()).toBe("segundo cambio");
  });

  it("soporta valores que no son cadenas", () => {
    render(42, 300);
    render(100, 300);

    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(ultimoEmitido()).toBe(100);
  });

  it("respeta retrasos personalizados", () => {
    render("inicial", 500);
    render("cambiado", 500);

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(ultimoEmitido()).toBe("inicial");

    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(ultimoEmitido()).toBe("cambiado");
  });

  it("limpia el temporizador al desmontar", () => {
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");

    render("inicial", 300);
    render("cambiado", 300);

    act(() => root.unmount());
    mounted = false;

    expect(clearSpy).toHaveBeenCalled();

    // Avanzar el tiempo tras desmontar no debe provocar errores ni actualizaciones.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(ultimoEmitido()).toBe("inicial");
  });
});

/** @vitest-environment jsdom */
import { describe, it, expect, vi, beforeEach, afterEach } from "vite-plus/test";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("@/hooks/useCustomerInteractionAnalysis", () => ({
  useTicketExperienceTimeline: () => ({
    data: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}));

import { TicketSentimentTimeline } from "@/components/intelligence-dashboard/TicketSentimentTimeline";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("TicketSentimentTimeline", () => {
  it("inicia colapsada y muestra el contenido al presionar el encabezado", () => {
    act(() => {
      root.render(<TicketSentimentTimeline ticketId="ticket-1" canView />);
    });

    expect(container.textContent).toContain("Evolución de experiencia del ticket");
    expect(container.textContent).not.toContain("Sin interacciones analizables");

    const boton = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Evolución de experiencia del ticket"),
    );
    expect(boton?.getAttribute("aria-expanded")).toBe("false");

    act(() => {
      boton?.click();
    });

    expect(boton?.getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("Sin interacciones analizables");
  });
});

import { useEffect } from "react";

interface WebVitalsMetrics {
  name: string;
  value: number;
  delta: number;
  id: string;
  rating?: "good" | "needs-improvement" | "poor";
}

export function useWebVitals() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const reportVitals = (metric: WebVitalsMetrics) => {
      const { name, value, rating } = metric;

      console.log(`[WebVitals] ${name}:`, {
        value: Math.round(value),
        rating,
        unit: name === "CLS" ? "" : "ms",
      });

      if (rating === "poor") {
        console.warn(`[WebVitals] Poor ${name} detected:`, value);
      }
    };

    const onCLS = (metric: WebVitalsMetrics) => {
      reportVitals({ ...metric, value: metric.value * 1000 });
    };

    const onLCP = (metric: WebVitalsMetrics) => {
      reportVitals(metric);
    };

    const onINP = (metric: WebVitalsMetrics) => {
      reportVitals(metric);
    };

    let clsObserver: PerformanceObserver | null = null;
    let lcpObserver: PerformanceObserver | null = null;
    let inpObserver: PerformanceObserver | null = null;

    if ("PerformanceObserver" in window) {
      try {
        clsObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if ("hadRecentInput" in entry && !(entry as any).hadRecentInput) {
              onCLS({
                name: "CLS",
                value: (entry as any).value,
                delta: (entry as any).value,
                id: (entry as any).id,
              });
            }
          }
        });
        clsObserver.observe({ type: "layout-shift", buffered: true });
      } catch (e) {
        console.warn("CLS observer not supported");
      }

      try {
        lcpObserver = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          const lastEntry = entries[entries.length - 1] as any;
          onLCP({
            name: "LCP",
            value: lastEntry.startTime,
            delta: lastEntry.startTime,
            id: lastEntry.id,
          });
        });
        lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });
      } catch (e) {
        console.warn("LCP observer not supported");
      }

      try {
        inpObserver = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const inpEntry = entry as any;
            if (entry.entryType === "first-input") {
              onINP({
                name: "INP",
                value: inpEntry.processingStart - inpEntry.startTime,
                delta: inpEntry.processingStart - inpEntry.startTime,
                id: inpEntry.id,
              });
            }
          }
        });
        inpObserver.observe({ type: "first-input", buffered: true });
      } catch (e) {
        console.warn("INP observer not supported");
      }
    }

    return () => {
      clsObserver?.disconnect();
      lcpObserver?.disconnect();
      inpObserver?.disconnect();
    };
  }, []);
}

export default useWebVitals;

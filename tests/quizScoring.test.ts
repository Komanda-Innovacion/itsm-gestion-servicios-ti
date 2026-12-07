/**
 * Tests unitarios para la lógica de puntaje y utilidades del
 * Módulo de Trivias y Encuestas (espejo cliente de la fórmula SQL).
 */
import { describe, it, expect } from "vite-plus/test";
import { computeEarnedPoints, QUIZ_OPTION_STYLES } from "@/types/quiz";

describe("computeEarnedPoints (espejo de quiz_finalize_attempt)", () => {
  const POINTS = 1000;
  const LIMIT_MS = 20_000; // 20 segundos

  it("otorga el 100% si responde instantáneamente", () => {
    expect(computeEarnedPoints(POINTS, 0, LIMIT_MS)).toBe(POINTS);
  });

  it("otorga ~50% al agotar exactamente el timer", () => {
    expect(computeEarnedPoints(POINTS, LIMIT_MS, LIMIT_MS)).toBe(500);
  });

  it("aplica factor proporcional a mitad del tiempo", () => {
    // 10s de 20s → 0.5 + 0.5*(1-0.5) = 0.75
    expect(computeEarnedPoints(POINTS, 10_000, LIMIT_MS)).toBe(750);
  });

  it("limita respuestas tardías al máximo del timer (nunca negativo)", () => {
    // Respondió fuera de tiempo: el servidor recorta a limit_ms → 50%
    expect(computeEarnedPoints(POINTS, 60_000, LIMIT_MS)).toBe(500);
  });

  it("redondea correctamente para puntos no múltiplos", () => {
    // points=1000, responseMs=1ms → floor(999.975)=1000 tras round(999.975)
    expect(computeEarnedPoints(POINTS, 1, LIMIT_MS)).toBe(
      Math.round(POINTS * (0.5 + 0.5 * (1 - 1 / LIMIT_MS))),
    );
  });

  it("soporta límites por pregunta distintos al default", () => {
    // q.time_limit = 5s, respondió en 2.5s → 75% de los puntos de la pregunta
    expect(computeEarnedPoints(2000, 2_500, 5_000)).toBe(1500);
  });

  it("evita división por cero con límite inválido", () => {
    expect(computeEarnedPoints(POINTS, 1234, 0)).toBe(500);
  });
});

describe("QUIZ_OPTION_STYLES", () => {
  it("define 4 estilos únicos estilo Kahoot", () => {
    expect(QUIZ_OPTION_STYLES).toHaveLength(4);
    const shapes = new Set(QUIZ_OPTION_STYLES.map((s) => s.shape));
    expect(shapes.size).toBe(4);
  });
});

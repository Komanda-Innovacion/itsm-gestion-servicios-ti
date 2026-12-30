/**
 * Guardia de regresión de los tokens de movimiento y del parser de KPIs.
 * Verifica que las curvas de aceleración personalizadas conserven sus
 * puntos de control (inicio 0, fin 1) y que el sobreimpulso de `outBack`
 * siga existiendo para el microfeedback.
 */
import { describe, expect, it } from "vite-plus/test";
import { easing, easingCss } from "@/lib/motion";
import { parseAnimatedValue } from "@/lib/animatedValue";

describe("curvas de aceleración personalizadas", () => {
  it("todas empiezan en 0 y terminan en 1", () => {
    for (const curva of Object.values(easing)) {
      expect(curva(0)).toBeCloseTo(0, 5);
      expect(curva(1)).toBeCloseTo(1, 5);
    }
  });

  it("outExpo acelera rápido al inicio y desacelera al final", () => {
    expect(easing.outExpo(0.5)).toBeGreaterThan(0.5);
    expect(easing.outExpo(0.25)).toBeGreaterThan(easing.outExpo(0.1));
  });

  it("outBack produce un sobreimpulso leve mayor que 1", () => {
    const valores = Array.from({ length: 100 }, (_, i) => easing.outBack(i / 100));
    expect(Math.max(...valores)).toBeGreaterThan(1);
    expect(Math.max(...valores)).toBeLessThan(1.2);
  });

  it("expone las mismas curvas en sintaxis CSS", () => {
    for (const valor of Object.values(easingCss)) {
      expect(valor).toMatch(/^cubic-bezier\(/);
    }
  });
});

describe("parseAnimatedValue", () => {
  it("acepta números enteros", () => {
    expect(parseAnimatedValue(42)).toMatchObject({ value: 42 });
  });

  it("separa el símbolo de moneda y conserva decimales", () => {
    const parsed = parseAnimatedValue("$12,345.50");
    expect(parsed).toMatchObject({ value: 12345.5, prefix: "$" });
    expect(parsed?.format.minimumFractionDigits).toBe(2);
    expect(parsed?.format.maximumFractionDigits).toBe(2);
  });

  it("devuelve null para textos sin número", () => {
    expect(parseAnimatedValue("—")).toBeNull();
    expect(parseAnimatedValue("")).toBeNull();
  });
});

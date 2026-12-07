/**
 * Guardia de regresión de contraste de los tokens globales del design system.
 *
 * Lee `src/index.css` (fuente única de verdad de los tokens) y verifica las
 * relaciones WCAG que se corrigieron en el hardening del login:
 *  - `--muted-foreground` ≥ 4.5:1 (texto normal, AA) en claro y oscuro.
 *  - `--ring` ≥ 3:1 frente a superficies adyacentes (indicador de foco, 1.4.11).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vite-plus/test";

type HSL = [number, number, number];

function leerBloque(css: string, selector: string): Record<string, string> {
  const inicio = css.indexOf(selector);
  if (inicio === -1) throw new Error(`No se encontró el selector ${selector}`);

  const apertura = css.indexOf("{", inicio);
  let profundidad = 0;
  let fin = apertura;

  for (let i = apertura; i < css.length; i += 1) {
    if (css[i] === "{") profundidad += 1;
    if (css[i] === "}") {
      profundidad -= 1;
      if (profundidad === 0) {
        fin = i;
        break;
      }
    }
  }

  const cuerpo = css.slice(apertura + 1, fin);
  const tokens: Record<string, string> = {};

  for (const linea of cuerpo.split("\n")) {
    const coincidencia = linea.match(/--([\w-]+)\s*:\s*([^;]+);/);
    if (coincidencia) tokens[`--${coincidencia[1]}`] = coincidencia[2].trim();
  }

  return tokens;
}

function parsearHsl(valor: string): HSL {
  const partes = valor
    .trim()
    .split(/\s+/)
    .map((parte) => Number.parseFloat(parte));
  if (partes.length !== 3 || partes.some((parte) => Number.isNaN(parte))) {
    throw new Error(`Valor HSL no reconocido: ${valor}`);
  }
  return [partes[0], partes[1], partes[2]];
}

function hslARgb([h, s, l]: HSL): [number, number, number] {
  const tono = (((h % 360) + 360) % 360) / 360;
  const saturacion = s / 100;
  const luminosidad = l / 100;
  const a = saturacion * Math.min(luminosidad, 1 - luminosidad);

  const canal = (n: number) => {
    const k = (n + tono * 12) % 12;
    return luminosidad - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };

  return [canal(0), canal(8), canal(4)];
}

function luminanciaRelativa([r, g, b]: [number, number, number]): number {
  const lineal = [r, g, b].map((canal) =>
    canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * lineal[0] + 0.7152 * lineal[1] + 0.0722 * lineal[2];
}

function contraste(tokenA: string, tokenB: string): number {
  const a = luminanciaRelativa(hslARgb(parsearHsl(tokenA)));
  const b = luminanciaRelativa(hslARgb(parsearHsl(tokenB)));
  const [claro, oscuro] = a > b ? [a, b] : [b, a];
  return (claro + 0.05) / (oscuro + 0.05);
}

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf-8");
const claro = leerBloque(css, ":root {");
const oscuro = leerBloque(css, ".dark {");

describe("tokens de contraste — tema claro", () => {
  it("--muted-foreground cumple AA (≥ 4.5:1) sobre fondo, tarjeta y muted", () => {
    expect(contraste(claro["--muted-foreground"], claro["--background"])).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contraste(claro["--muted-foreground"], claro["--card"])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(claro["--muted-foreground"], claro["--muted"])).toBeGreaterThanOrEqual(4.5);
  });

  it("--muted-foreground alcanza el objetivo recomendado (≥ 4.7:1) sobre el fondo", () => {
    expect(contraste(claro["--muted-foreground"], claro["--background"])).toBeGreaterThanOrEqual(
      4.7,
    );
  });

  it("--ring cumple el mínimo de 3:1 frente a superficies adyacentes", () => {
    expect(contraste(claro["--ring"], claro["--background"])).toBeGreaterThanOrEqual(3);
    expect(contraste(claro["--ring"], claro["--card"])).toBeGreaterThanOrEqual(3);
    expect(contraste(claro["--ring"], claro["--muted"])).toBeGreaterThanOrEqual(3);
    expect(contraste(claro["--ring"], claro["--border"])).toBeGreaterThanOrEqual(3);
  });

  it("--ring conserva la identidad cyan (tono 184°) sin alterar --primary", () => {
    expect(parsearHsl(claro["--ring"])[0]).toBe(184);
    expect(claro["--primary"]).toBe("184 100% 42%");
  });

  it("--foreground mantiene contraste AAA sobre el fondo", () => {
    expect(contraste(claro["--foreground"], claro["--background"])).toBeGreaterThanOrEqual(7);
  });
});

describe("tokens de contraste — tema oscuro", () => {
  it("--muted-foreground cumple AA (≥ 4.5:1) sobre fondo, tarjeta y muted", () => {
    expect(contraste(oscuro["--muted-foreground"], oscuro["--background"])).toBeGreaterThanOrEqual(
      4.5,
    );
    expect(contraste(oscuro["--muted-foreground"], oscuro["--card"])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(oscuro["--muted-foreground"], oscuro["--muted"])).toBeGreaterThanOrEqual(4.5);
  });

  it("--ring cumple el mínimo de 3:1 frente a superficies adyacentes", () => {
    expect(contraste(oscuro["--ring"], oscuro["--background"])).toBeGreaterThanOrEqual(3);
    expect(contraste(oscuro["--ring"], oscuro["--card"])).toBeGreaterThanOrEqual(3);
    expect(contraste(oscuro["--ring"], oscuro["--input"])).toBeGreaterThanOrEqual(3);
  });

  it("--foreground mantiene contraste AAA sobre el fondo", () => {
    expect(contraste(oscuro["--foreground"], oscuro["--background"])).toBeGreaterThanOrEqual(7);
  });
});

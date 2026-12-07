import { test, expect, type Page } from "@playwright/test";
import { bloquearFuentesExternas, instalarSupabaseSimulado } from "./support/auth-mock";

/**
 * Verifica en el navegador que los tokens globales aplicados al login respetan
 * los umbrales WCAG acordados en el hardening del design system.
 */

type Triplete = [number, number, number];

function hslARgb(valor: string): Triplete {
  const [h, s, l] = valor.split(/\s+/).map((parte) => Number.parseFloat(parte.replace("%", "")));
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

function luminancia([r, g, b]: Triplete): number {
  const lineal = [r, g, b].map((canal) =>
    canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * lineal[0] + 0.7152 * lineal[1] + 0.0722 * lineal[2];
}

function contraste(a: string, b: string): number {
  const la = luminancia(hslARgb(a));
  const lb = luminancia(hslARgb(b));
  const [claro, oscuro] = la > lb ? [la, lb] : [lb, la];
  return (claro + 0.05) / (oscuro + 0.05);
}

async function leerTokens(page: Page) {
  await bloquearFuentesExternas(page);
  await instalarSupabaseSimulado(page);
  await page.goto("/auth");
  await expect(page.getByRole("heading", { level: 2, name: /Bienvenido a ITSM/i })).toBeVisible();

  return page.evaluate(() => {
    const estilos = getComputedStyle(document.documentElement);
    const leer = (nombre: string) => estilos.getPropertyValue(nombre).trim();
    return {
      background: leer("--background"),
      card: leer("--card"),
      muted: leer("--muted"),
      mutedForeground: leer("--muted-foreground"),
      ring: leer("--ring"),
      primary: leer("--primary"),
    };
  });
}

test.describe("Tokens de contraste del design system", () => {
  test("16. tema claro: muted-foreground y ring cumplen WCAG", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "light"));
    const tokens = await leerTokens(page);
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    expect(contraste(tokens.mutedForeground, tokens.background)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tokens.mutedForeground, tokens.muted)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tokens.ring, tokens.background)).toBeGreaterThanOrEqual(3);
    expect(contraste(tokens.ring, tokens.card)).toBeGreaterThanOrEqual(3);
    // La identidad cyan del anillo se conserva (tono 184°) sin tocar --primary.
    expect(Number.parseFloat(tokens.ring.split(/\s+/)[0])).toBe(184);
    expect(tokens.primary).toBe("184 100% 42%");
  });

  test("17. tema oscuro: muted-foreground y ring cumplen WCAG", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    const tokens = await leerTokens(page);
    await expect(page.locator("html")).toHaveClass(/dark/);

    expect(contraste(tokens.mutedForeground, tokens.background)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tokens.mutedForeground, tokens.card)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tokens.ring, tokens.background)).toBeGreaterThanOrEqual(3);
    expect(contraste(tokens.ring, tokens.card)).toBeGreaterThanOrEqual(3);
  });
});

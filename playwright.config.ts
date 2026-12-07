import { defineConfig, devices } from "@playwright/test";

/**
 * Configuración E2E del proyecto.
 *
 * - Sirve la aplicación con el dev server en el puerto 8080.
 * - Las pruebas viven en `e2e/` y usan el sufijo `.e2e.ts` (convención del
 *   proyecto, igual que `tests-e2e/`) para no colisionar con Vitest.
 * - Todo el tráfico a Supabase y Google Fonts se intercepta en cada prueba:
 *   nunca se contacta el backend real ni se envían correos.
 */
const PUERTO = Number(process.env.E2E_BASE_PORT ?? 8080);

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: "es-MX",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `npm run dev -- --port ${PUERTO} --strictPort`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});

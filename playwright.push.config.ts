import { defineConfig } from "@playwright/test";

/**
 * Configuración dedicada a la prueba REAL de Web Push.
 *
 * Diferencias clave con `playwright.config.ts`:
 *  - Sirve el BUILD de producción (`vp preview`), no el dev server: en dev no
 *    existe /push-sw.js y `navigator.serviceWorker.ready` nunca resuelve.
 *  - Navegador con ventana visible (headless): las notificaciones del sistema
 *    operativo y el permiso real no son fiables en modo headless.
 *  - Un solo worker y en serie: comparte una sesión y un perfil persistentes.
 *
 * Uso:
 *   npm run test:e2e:push
 */
// Puerto propio (8090): el 8080 suele estar ocupado por otros servicios y el
// dev server de Vite. Se puede sobreescribir con E2E_PORT.
const PORT = Number(process.env.E2E_PORT ?? 8090);

export default defineConfig({
  testDir: "./tests-e2e",
  testMatch: "**/*.e2e.ts",
  fullyParallel: false,
  workers: 1,
  // El inicio de sesión es por código OTP al correo: el harness espera la acción
  // humana (hasta 18 min) y luego ejecuta las fases. Por eso el timeout del test
  // es mayor que la espera de login.
  timeout: 30 * 60 * 1000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    headless: false,
    permissions: ["notifications"],
    // Sin `actionTimeout`, cualquier locator que no aparezca espera hasta el
    // timeout del test (15 min) en lugar de fallar. Fue la causa del cuelgue #1.
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 300_000,
  },
});

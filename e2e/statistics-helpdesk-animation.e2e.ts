import { test, expect, type Page } from "@playwright/test";
import { bloquearFuentesExternas } from "./support/auth-mock";

/**
 * Verifica en el navegador la entrada escalonada de la pestaña Help Desk
 * de Estadísticas: cada bloque directo entra con la animación `stagger-in`
 * y un desfase creciente.
 *
 * La sesión se siembra directo en el almacenamiento del navegador y TODO el
 * tráfico a Supabase se intercepta a nivel de red: nunca se contacta el
 * backend real ni se envían correos.
 */

const CLAVE_SESION = "sb-tu_proyecto-auth-token";
const CORREO = "persona@ejemplo.com";

const SESION_SIMULADA = {
  access_token: "access-token-simulado-e2e",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: "refresh-token-simulado-e2e",
  user: {
    id: "00000000-0000-4000-8000-000000000001",
    aud: "authenticated",
    role: "authenticated",
    email: CORREO,
    email_confirmed_at: "2026-01-01T00:00:00.000Z",
    phone: "",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  },
};

const CABECERAS_CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-expose-headers": "*",
};

/** Intercepta cualquier llamada al proyecto de Supabase (incluido el host de
 *  respaldo cuando no hay `.env`) y la responde vacía: los módulos caen en su
 *  modo "sin datos" y la pestaña Help Desk se renderiza de todos modos. */
async function instalarRedSimulada(page: Page) {
  await page.route(/\.supabase\.co\//, async (ruta) => {
    const peticion = ruta.request();
    const url = new URL(peticion.url());

    if (peticion.method() === "OPTIONS") {
      await ruta.fulfill({ status: 204, headers: CABECERAS_CORS });
      return;
    }

    const responder = (cuerpo: unknown) =>
      ruta.fulfill({
        status: 200,
        headers: { ...CABECERAS_CORS, "content-type": "application/json" },
        body: JSON.stringify(cuerpo),
      });

    if (url.pathname.startsWith("/rest/v1/")) {
      await responder([]);
      return;
    }

    await responder({});
  });
}

async function entrarAplicacion(page: Page) {
  await instalarRedSimulada(page);
  await bloquearFuentesExternas(page);

  await page.addInitScript(
    ([clave, sesion, correo]) => {
      localStorage.clear();
      localStorage.setItem("theme", "light");
      localStorage.setItem(clave, JSON.stringify(sesion));
      localStorage.setItem("last_session_validation", String(Date.now()));
      void correo;
    },
    [CLAVE_SESION, SESION_SIMULADA, CORREO] as const,
  );
}

test.describe("Estadísticas — pestaña Help Desk animada", () => {
  test("cada bloque entra escalonado con stagger-in", async ({ page }) => {
    await entrarAplicacion(page);
    page.on("console", (mensaje) => {
      if (mensaje.type() === "error" || mensaje.type() === "warning") {
        console.log("CONSOLA", mensaje.type(), mensaje.text().slice(0, 300));
      }
    });
    page.on("pageerror", (error) => console.log("PAGEERROR", error.message.slice(0, 300)));
    await page.goto("/estadisticas");
    await page.waitForTimeout(4000);

    const diagnostico = await page.evaluate((clave) => ({
      url: location.pathname,
      claves: Object.keys(localStorage),
      sesion: localStorage.getItem(clave)?.slice(0, 80) ?? null,
    }), CLAVE_SESION);
    console.log("DIAGNOSTICO", JSON.stringify(diagnostico));

    const diagnosticoSupabase = await page.evaluate(async (clave) => {
      const modulo = await import("/src/integrations/supabase/client.ts");
      const auth = modulo.supabase.auth as unknown as {
        storageKey?: string;
        storage?: { getItem: (k: string) => string | null };
      };
      const { data, error } = await modulo.supabase.auth.getSession();
      const bruto = localStorage.getItem(clave);
      return {
        host: modulo.supabase.supabaseUrl,
        claveInterna: auth.storageKey ?? null,
        brutoPresente: Boolean(bruto),
        brutoParseado: bruto ? Object.keys(JSON.parse(bruto)) : null,
        storageKeyDirecto: auth.storage?.getItem(clave) !== null,
        tieneSesion: Boolean(data.session),
        usuario: data.session?.user?.email ?? null,
        error: error?.message ?? null,
      };
    }, CLAVE_SESION);
    console.log("DIAGNOSTICO_SUPABASE", JSON.stringify(diagnosticoSupabase));

    await expect(
      page.getByRole("heading", { name: "Estadísticas", level: 1 }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByRole("combobox", { name: "Seleccionar módulo de estadísticas" }),
    ).toContainText("Help Desk", { timeout: 20_000 });
    const pestana = page.getByRole("tab", { name: "Resumen y SLA" });
    await expect(pestana).toBeVisible({ timeout: 20_000 });
    await pestana.click();

    const contenedor = page.locator('[role="tabpanel"][data-state="active"] .stagger-in').first();
    await expect(contenedor).toBeVisible({ timeout: 20_000 });

    const bloques = contenedor.locator("> *");
    await expect(bloques.first()).toBeVisible({ timeout: 20_000 });

    const animaciones = await contenedor.evaluate((contenedorHtml) =>
      Array.from(contenedorHtml.children).map((elemento) => {
        const estilo = getComputedStyle(elemento);
        return {
          nombre: estilo.animationName,
          duracion: estilo.animationDuration,
          retraso: estilo.animationDelay,
          relleno: estilo.animationFillMode,
        };
      }),
    );

    expect(animaciones.length).toBeGreaterThan(0);
    for (const bloque of animaciones) {
      expect(bloque.nombre).toContain("stagger-in");
      expect(bloque.relleno).toBe("both");
      expect(bloque.duracion).not.toBe("0s");
    }

    const aMilisegundos = (valor: string) => Number.parseFloat(valor) * 1000;
    const retrasos = animaciones.map((bloque) => aMilisegundos(bloque.retraso));
    for (let i = 1; i < retrasos.length; i += 1) {
      expect(retrasos[i]).toBeGreaterThanOrEqual(retrasos[i - 1]);
    }
    // El escalonamiento real: el último bloque espera más que el primero.
    expect(retrasos[retrasos.length - 1]).toBeGreaterThan(retrasos[0]);
    expect(Math.max(...retrasos)).toBeLessThanOrEqual(500);

    // Sin desbordamiento horizontal tras la animación.
    const sinDesborde = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
    );
    expect(sinDesborde).toBe(true);
  });
});

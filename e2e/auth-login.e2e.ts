import { test, expect, type Page } from "@playwright/test";
import {
  bloquearFuentesExternas,
  instalarSupabaseSimulado,
  prepararAlmacenamiento,
  type PeticionesSimuladas,
} from "./support/auth-mock";

/**
 * Pruebas E2E del login ITSM (`/auth`).
 *
 * Todo el tráfico a Supabase y a Google Fonts se intercepta a nivel de red:
 * las pruebas son reproducibles, no envían correos ni tocan datos reales.
 */

const FRASE_PRINCIPAL = "Tecnología conectada. Operaciones bajo control.";
const CORREO_VALIDO = "persona@ejemplo.com";
const FONDO_CLARO = "rgb(242, 240, 238)";
const FONDO_OSCURO = "rgb(14, 16, 21)";
const MUTED_FOREGROUND_CLARO = "rgb(96, 100, 113)";
const ANILLO_FOCO_CLARO = "rgb(0, 133, 143)";

async function abrirLogin(page: Page, tema: "light" | "dark" = "light") {
  await bloquearFuentesExternas(page);
  await prepararAlmacenamiento(page, tema);
  await page.goto("/auth");
  await expect(page.getByRole("heading", { level: 2, name: /Bienvenido a ITSM/i })).toBeVisible();
}

async function solicitarCodigo(page: Page, peticiones: PeticionesSimuladas) {
  await page.getByLabel("Correo electrónico").fill(CORREO_VALIDO);
  await page.getByRole("button", { name: /Enviar código de acceso/i }).click();
  await expect(page.getByLabel("Código de verificación")).toBeVisible();
  expect(peticiones.otp).toBe(1);
}

/** Recorre el orden de tabulación hasta enfocar el elemento indicado. */
async function tabularHasta(page: Page, objetivo: ReturnType<Page["locator"]>, maximo = 8) {
  for (let intento = 0; intento < maximo; intento += 1) {
    await page.keyboard.press("Tab");
    const enfocado = await objetivo.evaluate((elemento) => elemento === document.activeElement);
    if (enfocado) return true;
  }
  return false;
}

test.describe("Login ITSM — renderizado y temas", () => {
  test("1. renderiza la estructura completa del login", async ({ page }) => {
    await instalarSupabaseSimulado(page);
    await abrirLogin(page);

    await expect(page.getByRole("heading", { level: 1, name: FRASE_PRINCIPAL })).toBeVisible();
    await expect(page.getByRole("heading", { level: 2, name: /Bienvenido a ITSM/i })).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByRole("button", { name: /Enviar código de acceso/i })).toBeDisabled();
    await expect(page.locator("footer")).toContainText("ITSM — Gestión de Servicios de TI");
    await expect(page.getByText("Soporte", { exact: true })).toBeVisible();
  });

  test("2. muestra la identidad ITSM y la organización configurable", async ({ page }) => {
    await instalarSupabaseSimulado(page);
    await abrirLogin(page);

    await expect(page.locator("header").getByText("Gestión de Servicios de TI")).toBeVisible();
    await expect(page.locator("header").getByText("la organización")).toBeVisible();
  });

  test("3. aplica el tema claro con los tokens corregidos", async ({ page }) => {
    await instalarSupabaseSimulado(page);
    await abrirLogin(page, "light");

    await expect(page.locator("html")).not.toHaveClass(/dark/);

    const fondo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(fondo).toBe(FONDO_CLARO);

    const colorAyuda = await page
      .getByText("Accede a su plataforma de gestión tecnológica.")
      .evaluate((elemento) => getComputedStyle(elemento).color);
    expect(colorAyuda).toBe(MUTED_FOREGROUND_CLARO);
  });

  test("4. aplica el tema oscuro", async ({ page }) => {
    await instalarSupabaseSimulado(page);
    await abrirLogin(page, "dark");

    await expect(page.locator("html")).toHaveClass(/dark/);

    const fondo = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(fondo).toBe(FONDO_OSCURO);
  });

  test("5. se adapta a móvil, tablet y escritorio sin desbordamiento horizontal", async ({
    page,
  }) => {
    await instalarSupabaseSimulado(page);

    for (const { ancho, alto, diagrama } of [
      { ancho: 390, alto: 844, diagrama: false },
      { ancho: 820, alto: 1180, diagrama: false },
      { ancho: 1440, alto: 900, diagrama: true },
      { ancho: 1920, alto: 1080, diagrama: true },
    ]) {
      await page.setViewportSize({ width: ancho, height: alto });
      await abrirLogin(page);

      const grupo = page.getByRole("group", { name: /Diagrama de infraestructura conectada/i });
      if (diagrama) {
        await expect(grupo).toBeVisible();
        await expect(page.locator("header")).toBeVisible();
      } else {
        await expect(grupo).toBeHidden();
      }

      const sinDesbordamiento = await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1,
      );
      expect(sinDesbordamiento, `Sin overflow horizontal a ${ancho}px`).toBe(true);
    }
  });
});

test.describe("Login ITSM — flujo OTP", () => {
  test("6. valida el correo y no envía OTP con un formato inválido", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await abrirLogin(page);

    const correo = page.getByLabel("Correo electrónico");
    await correo.fill("correo-invalido");
    await page.getByRole("button", { name: /Enviar código de acceso/i }).click();

    const validez = await correo.evaluate((elemento) => {
      const campo = elemento as HTMLInputElement;
      return { valido: campo.validity.valid, mensaje: campo.validationMessage };
    });

    expect(validez.valido).toBe(false);
    expect(validez.mensaje.length).toBeGreaterThan(0);
    await expect(page.getByLabel("Código de verificación")).toHaveCount(0);
    expect(peticiones.otp).toBe(0);
  });

  test("7. envía el OTP contra el entorno simulado sin crear usuarios ni correos reales", async ({
    page,
  }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await abrirLogin(page);

    await page.getByLabel("Correo electrónico").fill(CORREO_VALIDO);
    await page.getByRole("button", { name: /Enviar código de acceso/i }).click();

    await expect(page.getByLabel("Código de verificación")).toBeVisible();
    expect(peticiones.otp).toBe(1);
    expect(peticiones.ultimoPayloadOtp).toMatchObject({
      email: CORREO_VALIDO,
    });
    expect(peticiones.ultimoPayloadOtp).not.toHaveProperty("create_user");
  });

  test("8. transiciona al formulario de código con el destinatario visible", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await abrirLogin(page);
    await solicitarCodigo(page, peticiones);

    await expect(page.getByRole("status")).toContainText("Enviamos un código a");
    await expect(page.getByRole("status")).toContainText(CORREO_VALIDO);
    await expect(page.getByRole("button", { name: /Cambiar correo/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Reenviar/i })).toBeDisabled();
  });

  test("9. mantiene deshabilitado el botón con un código incompleto", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await abrirLogin(page);
    await solicitarCodigo(page, peticiones);

    const codigo = page.getByLabel("Código de verificación");
    const verificar = page.getByRole("button", { name: /Verificar y acceder/i });

    await codigo.fill("123");
    await expect(verificar).toBeDisabled();

    await codigo.fill("abc123");
    await expect(codigo).toHaveValue("123");
    await expect(verificar).toBeDisabled();

    await codigo.fill("12345678");
    await expect(verificar).toBeEnabled();
  });

  test("10. verifica el código correctamente y navega al inicio", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page, { verificacionExitosa: true });
    await abrirLogin(page);
    await solicitarCodigo(page, peticiones);

    await page.getByLabel("Código de verificación").fill("12345678");
    await page.getByRole("button", { name: /Verificar y acceder/i }).click();

    await expect(page.getByText(/¡Inicio de sesión exitoso!/i)).toBeVisible();
    expect(peticiones.verificacion).toBe(1);
    expect(peticiones.ultimoPayloadVerificacion).toMatchObject({
      email: CORREO_VALIDO,
      token: "12345678",
      type: "email",
    });
    await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
  });

  test("11. muestra el error de código incorrecto sin salir del paso de código", async ({
    page,
  }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await abrirLogin(page);
    await solicitarCodigo(page, peticiones);

    await page.getByLabel("Código de verificación").fill("00000000");
    await page.getByRole("button", { name: /Verificar y acceder/i }).click();

    const alerta = page.getByRole("alert");
    await expect(alerta).toContainText("Token has expired or is invalid");
    await expect(alerta).toContainText("Intentos restantes: 4");
    await expect(page.getByLabel("Código de verificación")).toBeVisible();
    expect(peticiones.verificacion).toBe(1);
  });

  test("12. anuncia el error cuando el envío de OTP falla", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page, {
      estadoOtp: 500,
      mensajeErrorOtp: "Servicio de correo no disponible",
    });
    await abrirLogin(page);

    await page.getByLabel("Correo electrónico").fill(CORREO_VALIDO);
    await page.getByRole("button", { name: /Enviar código de acceso/i }).click();

    const alerta = page.getByRole("alert");
    await expect(alerta).toContainText("Servicio de correo no disponible");
    await expect(alerta).toContainText("Intentos restantes: 4");
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    expect(peticiones.otp).toBe(1);
  });

  test("13. permite cambiar de correo y limpia el código y el error", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await abrirLogin(page);
    await solicitarCodigo(page, peticiones);

    await page.getByLabel("Código de verificación").fill("00000000");
    await page.getByRole("button", { name: /Verificar y acceder/i }).click();
    await expect(page.getByRole("alert")).toBeVisible();

    await page.getByRole("button", { name: /Cambiar correo/i }).click();

    await expect(page.getByLabel("Correo electrónico")).toHaveValue(CORREO_VALIDO);
    await expect(page.getByLabel("Código de verificación")).toHaveCount(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("14. muestra y actualiza la cuenta atrás de reenvío", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await abrirLogin(page);
    await solicitarCodigo(page, peticiones);

    const reenviar = page.getByRole("button", { name: /Reenviar en \d+s/i });
    await expect(reenviar).toBeVisible();
    await expect(reenviar).toBeDisabled();

    const textInicial = (await reenviar.textContent())?.trim() ?? "";
    expect(textInicial).toMatch(/^Reenviar en \d+s$/);

    await expect(reenviar).not.toHaveText(textInicial, { timeout: 5_000 });
    expect(peticiones.otp).toBe(1);
  });
});

test.describe("Login ITSM — accesibilidad", () => {
  test("15. permite completar el flujo por teclado con foco visible", async ({ page }) => {
    const peticiones = await instalarSupabaseSimulado(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await abrirLogin(page);

    const correo = page.getByLabel("Correo electrónico");
    await correo.focus();
    await page.keyboard.type(CORREO_VALIDO);

    await page.keyboard.press("Tab");
    const enviar = page.getByRole("button", { name: /Enviar código de acceso/i });
    await expect(enviar).toBeFocused();

    const leerSombra = () => enviar.evaluate((elemento) => getComputedStyle(elemento).boxShadow);
    await expect.poll(leerSombra, { timeout: 3_000 }).toContain(ANILLO_FOCO_CLARO);

    await page.keyboard.press("Enter");
    const codigo = page.getByLabel("Código de verificación");
    await expect(codigo).toBeVisible();

    // El foco se reubica recorriendo los elementos interactivos del paso de código.
    const alcanzoCodigo = await tabularHasta(page, codigo);
    expect(alcanzoCodigo, "El campo de código es alcanzable con Tab").toBe(true);

    await page.keyboard.type("12345678");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /Verificar y acceder/i })).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(page.getByRole("alert")).toBeVisible();
    expect(peticiones.verificacion).toBe(1);
  });
});

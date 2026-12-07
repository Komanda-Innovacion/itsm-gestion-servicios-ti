import {
  test,
  expect,
  chromium,
  type BrowserContext,
  type Page,
  type Worker,
} from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Prueba REAL de Web Push contra el proyecto de producción.
 *
 * No simula la recepción: el navegador se suscribe de verdad a FCM y la Edge
 * Function desplegada envía el mensaje cifrado. La evidencia se toma del
 * propio Service Worker:
 *   - evento `push` recibido (implica que el navegador descifró el payload),
 *   - llamada real a `showNotification` (se intercepta y se delega al original),
 *   - `registration.getNotifications()` del navegador.
 *
 * Nota: al activarse un Service Worker nuevo, `push-sw.ts` navega las pestañas
 * abiertas (por diseño). Por eso el harness readquiere la pestaña viva antes de
 * cada interacción en lugar de asumir que el objeto Page inicial sigue válido.
 *
 * Lo que NO cubre (se documenta en el informe):
 *   - la pintura del aviso por el sistema operativo (requiere observación humana),
 *   - el clic sobre la notificación del SO (no es automatizable de forma fiable).
 */

const PORT = process.env.E2E_PORT ?? "8090";
const APP_URL = `http://localhost:${PORT}`;
const PERFIL_URL = `${APP_URL}/perfil`;

/**
 * Perfil de navegador persistente entre ejecuciones: conserva la sesión de
 * Supabase, así que una segunda corrida no vuelve a pedir el código OTP.
 * `E2E_FRESH=1` lo borra antes de empezar (login desde cero).
 */
const PROFILE_DIR = process.env.E2E_PROFILE_DIR ?? path.join(os.tmpdir(), "tp-push-e2e-profile");

/**
 * Carrera con tiempo límite. Necesario porque varias llamadas del protocolo
 * (`page.evaluate`, `context.storageState`) NO respetan `actionTimeout` y
 * pueden quedarse colgadas indefinidamente (ver informe: la corrida anterior
 * murió por un `evaluate` pendiente de 120 s).
 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label}: sin respuesta en ${ms} ms`)), ms);
    timer.unref?.();
  });
  return Promise.race([
    promise.finally(() => {
      if (timer) clearTimeout(timer);
    }),
    timeout,
  ]);
}

type SwE2EState = {
  pushes: Array<{ hasData: boolean; at: number }>;
  notifications: Array<{ title?: string; body?: string; data?: unknown; at: number }>;
};

type Session = { token: string; userId: string; supabaseOrigin: string };

/**
 * Devuelve la pestaña de la app (no «la primera»): durante el login se crean
 * pestañas en blanco y quedarse con `pages()[0]` apuntaba a la pestaña
 * equivocada (ver corrida 7: 11 pestañas, el código se buscaba en otra).
 */
async function ensurePage(context: BrowserContext, url?: string): Promise<Page> {
  const abiertas = context.pages().filter((p) => !p.isClosed());
  if (url) {
    const exacta = abiertas.find((p) => p.url().startsWith(url));
    if (exacta) return exacta;
  }
  const appPage =
    abiertas.find((p) => p.url().startsWith(APP_URL)) ??
    abiertas.find((p) => p.url() !== "about:blank") ??
    abiertas[0];
  const page = appPage ?? (await context.newPage());
  if (url && !page.url().startsWith(url)) {
    await page.goto(url, { waitUntil: "domcontentloaded" });
  }
  return page;
}

/** Cierra pestañas en blanco que dejan las llamadas de protocolo. */
async function closeBlankPages(context: BrowserContext): Promise<void> {
  for (const page of context.pages()) {
    if (page.isClosed()) continue;
    if (page.url() === "about:blank") await page.close().catch(() => undefined);
  }
}

/** Payload del JWT (no valida firma: solo lee `iss`). */
function decodeJwtPayload(token: string): { iss?: string } {
  const part = token.split(".")[1];
  if (!part) throw new Error("JWT malformado");
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

function sessionFromToken(token: string, userId: string): Session {
  const { iss } = decodeJwtPayload(token);
  if (!iss) throw new Error("El JWT no incluye el emisor (iss)");
  return { token, userId, supabaseOrigin: new URL(iss).origin };
}

/**
 * Captura la sesión desde la red, sin depender del hilo principal de la página:
 * el inicio de sesión llama a `POST /auth/v1/verify` y esa respuesta ya trae
 * `access_token` y `user.id`.
 */
function captureSessionFromNetwork(context: BrowserContext): { get: () => Session | null } {
  let session: Session | null = null;
  context.on("response", (response) => {
    if (!response.url().includes("/auth/v1/verify")) return;
    if (response.status() !== 200) return;
    response
      .json()
      .then((json) => {
        const token = (json as { access_token?: string }).access_token;
        const userId = (json as { user?: { id?: string } }).user?.id;
        if (token && userId) session = sessionFromToken(token, userId);
      })
      .catch(() => undefined);
  });
  return { get: () => session };
}

/**
 * Sesión desde localStorage de cada pestaña.
 *
 * No se usa `context.storageState()`: cuando la pestaña aún no tiene sesión,
 * Playwright abre una pestaña temporal por llamada y el Service Worker la
 * vuelve a navegar, así que se quedan colgadas y se acumulan (corrida 7:
 * 11 pestañas). `page.evaluate` con `withTimeout` no crea pestañas.
 */
async function hasSessionInAnyPageDirect(context: BrowserContext): Promise<Session | null> {
  for (const page of context.pages()) {
    if (page.isClosed()) continue;
    try {
      const result = await withTimeout(
        page.evaluate(() => {
          const key = Object.keys(localStorage).find(
            (k) => k.startsWith("sb-") && k.endsWith("-auth-token"),
          );
          if (!key) return null;
          try {
            const parsed = JSON.parse(localStorage.getItem(key) as string);
            const token = parsed?.access_token as string | undefined;
            const userId = parsed?.user?.id as string | undefined;
            if (!token || !userId) return null;
            const part = token.split(".")[1];
            if (!part) return null;
            const payload = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
            const iss = payload?.iss as string | undefined;
            if (!iss) return null;
            return { token, userId, iss };
          } catch {
            return null;
          }
        }),
        3000,
        "direct-ls",
      );
      if (result) {
        return {
          token: result.token,
          userId: result.userId,
          supabaseOrigin: new URL(result.iss).origin,
        };
      }
    } catch {
      // Ignorar páginas en navegación
    }
  }
  return null;
}

async function findSession(
  context: BrowserContext,
  capture: { get: () => Session | null },
): Promise<Session | null> {
  const fromNetwork = capture.get();
  if (fromNetwork) return fromNetwork;
  return hasSessionInAnyPageDirect(context);
}

/** Pestaña con el campo del código visible (en cualquier pestaña del contexto). */
async function findOtpPage(context: BrowserContext): Promise<Page | null> {
  for (const page of context.pages()) {
    if (page.isClosed()) continue;
    const visible = await withTimeout(
      page.locator("#code").isVisible(),
      2_000,
      "isVisible(#code)",
    ).catch(() => false);
    if (visible) return page;
  }
  return null;
}

/** Espera a que el formulario pase al paso del código (tras pedir el OTP). */
async function esperarPasoCodigo(context: BrowserContext, timeoutMs: number): Promise<Page | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const page = await findOtpPage(context);
    if (page) return page;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  return null;
}

async function ensureLoggedIn(
  context: BrowserContext,
  capture: { get: () => Session | null },
): Promise<void> {
  // El SW se registra al cargar la app y, al activarse, recarga las pestañas.
  // Si se pide el OTP antes, esa recarga reinicia el formulario y el código
  // deja de poder introducirse (corrida 8). Se espera la activación primero.
  const base = await ensurePage(context, `${APP_URL}/`);
  await base
    .waitForFunction(
      async () => {
        const reg = await navigator.serviceWorker.getRegistration();
        return !!reg?.active;
      },
      null,
      { timeout: 30_000 },
    )
    .catch(() => undefined);
  await new Promise((resolve) => setTimeout(resolve, 3_000));

  const page = await ensurePage(context, `${APP_URL}/auth`);
  await page.waitForLoadState("load").catch(() => undefined);

  if (await findSession(context, capture)) return;

  const email = process.env.E2E_EMAIL || "eavalos@towerpizza.net";
  try {
    const emailInput = page.locator("#email");
    const formVisible = await withTimeout(emailInput.isVisible(), 5_000, "isVisible(#email)").catch(
      () => false,
    );
    if (formVisible) {
      await emailInput.fill(email, { timeout: 20_000 }).catch(() => undefined);
      await page
        .getByRole("button", { name: /Enviar c[oó]digo/i })
        .click({ timeout: 20_000 })
        .catch(() => undefined);
      console.log(`Código OTP solicitado a ${email}.`);
      const pasoCodigo = await esperarPasoCodigo(context, 12_000);
      console.log(
        pasoCodigo
          ? "✓ Formulario en el paso del código."
          : "⚠ No apareció el campo del código: posible límite de envíos de Supabase.",
      );
    }
  } catch {
    // La pantalla puede haber cambiado (sesión previa, redirección…).
  }

  const otpFile = process.env.E2E_OTP_FILE;
  console.log("\n================ ACCIÓN REQUERIDA ================");
  console.log("Inicia sesión en la ventana de Chromium (correo + código OTP).");
  if (otpFile) {
    console.log(`Alternativa desde la terminal: echo 123456 > ${otpFile}`);
    console.log("El harness leerá ese código y lo enviará solo.");
  }
  console.log("Máximo 18 minutos de espera.");
  console.log("==================================================\n");

  const submitted = { code: "" };
  const deadline = Date.now() + 18 * 60_000;
  let lastHeartbeat = Date.now();
  while (Date.now() < deadline) {
    if (await findSession(context, capture)) {
      console.log("✓ Sesión detectada, continuando…");
      return;
    }
    await closeBlankPages(context).catch(() => undefined);
    if (otpFile) {
      await trySubmitOtpFromFile(context, submitted).catch(() => false);
    }
    if (Date.now() - lastHeartbeat >= 30_000) {
      lastHeartbeat = Date.now();
      const remaining = Math.ceil((deadline - Date.now()) / 1000);
      const abiertas = context.pages().filter((open) => !open.isClosed());
      const urls = abiertas
        .map((open) => open.url())
        .slice(0, 3)
        .join(" | ");
      console.log(
        `… esperando inicio de sesión (${remaining}s restantes) — ${abiertas.length} pestaña(s): ${urls}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  throw new Error("No se detectó inicio de sesión en 18 minutos");
}

/**
 * Envía el código escrito en `E2E_OTP_FILE` (p. ej. `/tmp/otp.txt`), para poder
 * completar el login desde la terminal sin tocar la ventana de Chromium.
 * Recorre TODAS las pestañas: la del formulario no siempre es `pages()[0]`.
 */
async function trySubmitOtpFromFile(
  context: BrowserContext,
  alreadySubmitted: { code: string },
): Promise<boolean> {
  const otpFile = process.env.E2E_OTP_FILE;
  if (!otpFile) return false;

  let code = "";
  try {
    code = fs.readFileSync(otpFile, "utf8").replace(/\D/g, "").slice(0, 6);
  } catch {
    return false;
  }
  if (code.length !== 6 || code === alreadySubmitted.code) return false;

  const page = await findOtpPage(context);
  if (!page) return false;

  await page
    .locator("#code")
    .fill(code, { timeout: 10_000 })
    .catch(() => undefined);
  await page
    .getByRole("button", { name: /^Acceder$/ })
    .click({ timeout: 15_000 })
    .catch(() => undefined);
  alreadySubmitted.code = code;
  console.log(`→ Código leído de ${otpFile}; esperando la verificación…`);
  return true;
}

async function waitForPushWorker(context: BrowserContext): Promise<Worker> {
  const existing = context.serviceWorkers().find((w) => w.url().includes("push-sw.js"));
  if (existing) return existing;
  return context.waitForEvent("serviceworker", {
    predicate: (w) => w.url().includes("push-sw.js"),
    timeout: 60_000,
  });
}

/**
 * Abre Perfil y activa la pestaña «Preferencias», que es donde vive la sección
 * de notificaciones push. Radix desmonta el contenido de las pestañas
 * inactivas, así que sin este clic el texto «Notificaciones Push» no existe
 * en el DOM (causa de las corridas 2-4).
 */
async function openPerfilPush(context: BrowserContext): Promise<Page> {
  const page = await ensurePage(context, PERFIL_URL);
  await page.waitForLoadState("load").catch(() => undefined);
  const heading = page.getByText("Notificaciones Push").first();
  const alreadyOpen = await withTimeout(heading.isVisible(), 3_000, "isVisible(push)").catch(
    () => false,
  );
  if (alreadyOpen) return page;
  await page
    .getByRole("tab", { name: /Preferencias/i })
    .click({ timeout: 20_000 })
    .catch(() => undefined);
  await expect(heading).toBeVisible({ timeout: 30_000 });
  return page;
}

/** Instrumenta el SW: registra eventos push y llamadas a showNotification. */
async function instrumentServiceWorker(sw: Worker): Promise<void> {
  await withTimeout(
    sw.evaluate(() => {
      const scope = self as unknown as {
        __e2ePush?: {
          pushes: Array<{ hasData: boolean; at: number }>;
          notifications: Array<{ title?: string; body?: string; data?: unknown; at: number }>;
        };
        registration: ServiceWorkerRegistration;
        addEventListener: (type: string, listener: (event: unknown) => void) => void;
      };

      scope.__e2ePush = { pushes: [], notifications: [] };

      // Listener adicional: NO lee event.data para no consumir el cuerpo que usa
      // el handler real de la aplicación.
      scope.addEventListener("push", (event) => {
        const hasData = !!(event as { data?: unknown }).data;
        scope.__e2ePush?.pushes.push({ hasData, at: Date.now() });
      });

      // Intercepta showNotification y delega en la implementación original.
      const registration = scope.registration;
      const original = registration.showNotification.bind(registration);
      registration.showNotification = ((title: string, options?: NotificationOptions) => {
        scope.__e2ePush?.notifications.push({
          title,
          body: options?.body,
          data: options?.data,
          at: Date.now(),
        });
        return original(title, options);
      }) as typeof registration.showNotification;
    }),
    15_000,
    "instrumentServiceWorker",
  );
}

async function readSwState(sw: Worker): Promise<SwE2EState> {
  return withTimeout(
    sw.evaluate(() => {
      const scope = self as unknown as { __e2ePush?: SwE2EState };
      return scope.__e2ePush ?? { pushes: [], notifications: [] };
    }),
    10_000,
    "readSwState",
  );
}

/** Invoca la Edge Function real (el mismo endpoint que usa la app). */
async function invokeSendPush(
  session: Session,
  title: string,
  body: string,
): Promise<{ status: number; sent: number; total: number }> {
  const res = await fetch(`${session.supabaseOrigin}/functions/v1/send-push-notification`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.token}`,
    },
    body: JSON.stringify({
      userId: session.userId,
      title,
      body,
      data: { source: "e2e", at: new Date().toISOString() },
    }),
  });

  // Solo se leen contadores. La respuesta ya no incluye endpoints de
  // dispositivo (hallazgo H12 corregido en la Fase 3): los fallos llegan
  // agrupados por mensaje en `failures`, que tampoco se registra aquí.
  const json = (await res.json().catch(() => ({}))) as { sent?: number; total?: number };
  return { status: res.status, sent: json.sent ?? 0, total: json.total ?? 0 };
}

test("Web Push real: suscripción, recepción (visible / segundo plano / pestaña cerrada) y baja", async () => {
  if (process.env.E2E_FRESH === "1") {
    fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(PROFILE_DIR, { recursive: true });

  const context = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    viewport: { width: 1280, height: 900 },
    permissions: ["notifications"],
  });
  await context.grantPermissions(["notifications"], { origin: APP_URL });

  // Un diálogo nativo (alert/confirm) bloquearía la página: se registra y se
  // cierra para que el fallo quede en la evidencia en lugar de colgar el test.
  context.on("page", (newPage) => {
    newPage.on("dialog", (dialog) => {
      console.log(`⚠ Diálogo nativo (${dialog.type()}): ${dialog.message()}`);
      void dialog.dismiss().catch(() => undefined);
    });
  });
  const capture = captureSessionFromNetwork(context);

  try {
    await test.step("Iniciar sesión", async () => {
      await ensureLoggedIn(context, capture);
      await expect
        .poll(async () => (await findSession(context, capture)) !== null, { timeout: 15_000 })
        .toBe(true);
    });

    await test.step("Esperar Service Worker y abrir Perfil", async () => {
      const probe = await ensurePage(context, `${APP_URL}/`);
      await probe.waitForFunction(
        async () => {
          const reg = await navigator.serviceWorker.getRegistration();
          return !!reg?.active;
        },
        null,
        { timeout: 60_000 },
      );
      // El SW navega las pestañas al activarse: dar margen y readquirir.
      await new Promise((resolve) => setTimeout(resolve, 3000));
      await openPerfilPush(context);
    });

    const sw = await waitForPushWorker(context);
    await instrumentServiceWorker(sw);

    let page = await openPerfilPush(context);
    const session = await findSession(context, capture);
    if (!session) throw new Error("No se pudo leer la sesión de Supabase (red ni localStorage)");

    await test.step("Suscribirse a Web Push desde la UI", async () => {
      page = await openPerfilPush(context);
      const activate = page.getByRole("button", { name: /Activar notificaciones/i });
      if (await activate.isVisible().catch(() => false)) {
        await activate.click();
      }
      await expect(page.getByRole("button", { name: /Enviar prueba/i })).toBeVisible({
        timeout: 45_000,
      });
    });

    await test.step("Fase A: pestaña visible — envío desde la UI", async () => {
      page = await openPerfilPush(context);
      const before = await readSwState(sw);

      const [response] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes("/functions/v1/send-push-notification") &&
            r.request().method() === "POST",
          { timeout: 60_000 },
        ),
        page.getByRole("button", { name: /Enviar prueba/i }).click(),
      ]);

      expect(response.status()).toBe(200);
      const payload = (await response.json()) as { sent?: number; total?: number };
      expect(payload.sent).toBeGreaterThanOrEqual(1);

      await expect
        .poll(async () => (await readSwState(sw)).notifications.length, { timeout: 30_000 })
        .toBeGreaterThan(before.notifications.length);

      const state = await readSwState(sw);
      const last = state.notifications[state.notifications.length - 1];
      expect(last.title).toBe("🔔 Prueba de notificación");
      expect(last.body).toBe("Las notificaciones push están funcionando correctamente");
      expect(state.pushes.some((p) => p.hasData)).toBe(true);

      const registered = await withTimeout(
        sw.evaluate(() => {
          const scope = self as unknown as { registration: ServiceWorkerRegistration };
          return scope.registration.getNotifications().then((list) => list.map((n) => n.title));
        }),
        10_000,
        "getNotifications",
      );
      expect(registered).toContain("🔔 Prueba de notificación");

      console.log(
        `✓ Fase A: proveedor sent=${payload.sent}/${payload.total}; evento push + showNotification observados`,
      );
    });

    await test.step("Fase B: pestaña en segundo plano", async () => {
      const bg = await context.newPage();
      await bg.goto("about:blank");
      await bg.bringToFront();

      const before = await readSwState(sw);
      const result = await invokeSendPush(
        session,
        "🧪 E2E pestaña en segundo plano",
        "Mensaje enviado con la app en segundo plano",
      );
      expect(result.status).toBe(200);
      expect(result.sent).toBeGreaterThanOrEqual(1);

      await expect
        .poll(async () => (await readSwState(sw)).notifications.length, { timeout: 30_000 })
        .toBeGreaterThan(before.notifications.length);

      const state = await readSwState(sw);
      expect(state.notifications.some((n) => n.title === "🧪 E2E pestaña en segundo plano")).toBe(
        true,
      );
      console.log(
        `✓ Fase B: proveedor sent=${result.sent}/${result.total}; push recibido en segundo plano`,
      );

      await bg.close();
    });

    await test.step("Fase C: pestaña de la app cerrada", async () => {
      const keeper = await context.newPage();
      await keeper.goto("about:blank");
      await keeper.bringToFront();

      for (const open of context.pages()) {
        if (open !== keeper && !open.isClosed()) await open.close().catch(() => undefined);
      }

      const result = await invokeSendPush(
        session,
        "🧪 E2E pestaña cerrada",
        "Mensaje enviado sin pestaña de la aplicación abierta",
      );
      expect(result.status).toBe(200);
      expect(result.sent).toBeGreaterThanOrEqual(1);

      // Reabrir la app y comprobar que el SW registró la notificación: prueba
      // real de que showNotification() se ejecutó aunque la pestaña estuviera cerrada.
      const reopened = await context.newPage();
      await reopened.goto(`${APP_URL}/`);
      await reopened.waitForFunction(
        async () => {
          const reg = await navigator.serviceWorker.getRegistration();
          const list = (await reg?.getNotifications()) ?? [];
          return list.some((n) => n.title === "🧪 E2E pestaña cerrada");
        },
        null,
        { timeout: 60_000 },
      );
      console.log(
        `✓ Fase C: proveedor sent=${result.sent}/${result.total}; notificación registrada por el SW`,
      );
      page = reopened;
    });

    await test.step("Limpieza: desactivar la suscripción de prueba", async () => {
      page = await openPerfilPush(context);
      await page.getByRole("button", { name: /Desactivar notificaciones/i }).click();
      await expect(page.getByRole("button", { name: /Activar notificaciones/i })).toBeVisible({
        timeout: 30_000,
      });
      console.log("✓ Limpieza: suscripción eliminada desde la UI");
    });
  } finally {
    await context.close().catch(() => undefined);
    console.log(
      `Perfil conservado para la próxima corrida: ${PROFILE_DIR} (E2E_FRESH=1 lo reinicia)`,
    );
  }
});

import type { Page } from "@playwright/test";

/**
 * Entorno de autenticación aislado para las pruebas E2E del login.
 *
 * Intercepta TODO el tráfico hacia el proyecto de Supabase (`*.supabase.co`) a
 * nivel de red del navegador:
 *  - nunca se contacta el backend real,
 *  - nunca se envía un correo,
 *  - nunca se usan credenciales reales,
 *  - no se desactivan controles de seguridad de la aplicación.
 */

const PATRON_SUPABASE = /^https:\/\/[a-z0-9]+\.supabase\.co\//;

const CABECERAS_CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "access-control-expose-headers": "*",
};

export const IDENTIDAD_PREDETERMINADA = {
  id: true,
  nombre_organizacion: "la organización",
  logo_claro: null,
  logo_oscuro: null,
  tema_predeterminado: "light",
  frase_institucional: null,
  actualizado_en: "2026-01-01T00:00:00.000Z",
};

export const USUARIO_SIMULADO = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "persona@ejemplo.com",
  email_confirmed_at: "2026-01-01T00:00:00.000Z",
  phone: "",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  identities: [],
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

export interface OpcionesMocks {
  /** Registro de `platform_identity`. `null` simula una instalación sin identidad. */
  identidad?: typeof IDENTIDAD_PREDETERMINADA | null;
  /** Código HTTP de la función edge `auth-request-code` que envía el código. */
  estadoOtp?: number;
  /** Mensaje `{ error }` devuelto por `auth-request-code` cuando falla. */
  mensajeErrorOtp?: string;
  /** Si es `true`, `verifyOtp` devuelve una sesión válida. */
  verificacionExitosa?: boolean;
  /** Mensaje devuelto por `verifyOtp` cuando falla. */
  mensajeErrorVerificacion?: string;
}

export interface PeticionesSimuladas {
  otp: number;
  verificacion: number;
  identidad: number;
  /** Cuerpo JSON de la última solicitud de código (`auth-request-code`). */
  ultimoPayloadOtp: Record<string, unknown> | null;
  /** Cuerpo JSON de la última verificación enviada. */
  ultimoPayloadVerificacion: Record<string, unknown> | null;
}

export const sesionSimulada = (email: string) => ({
  access_token: "access-token-simulado-e2e",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: "refresh-token-simulado-e2e",
  user: { ...USUARIO_SIMULADO, email },
});

/**
 * Instala los mocks y devuelve el contador de peticiones para poder afirmar,
 * por ejemplo, que un correo inválido nunca dispara el envío de OTP.
 */
export async function instalarSupabaseSimulado(
  page: Page,
  opciones: OpcionesMocks = {},
): Promise<PeticionesSimuladas> {
  const {
    identidad = IDENTIDAD_PREDETERMINADA,
    estadoOtp = 200,
    mensajeErrorOtp = "No se pudo enviar el código.",
    verificacionExitosa = false,
    mensajeErrorVerificacion = "Token has expired or is invalid",
  } = opciones;

  const peticiones: PeticionesSimuladas = {
    otp: 0,
    verificacion: 0,
    identidad: 0,
    ultimoPayloadOtp: null,
    ultimoPayloadVerificacion: null,
  };

  await page.route(PATRON_SUPABASE, async (ruta) => {
    const peticion = ruta.request();
    const url = new URL(peticion.url());
    const metodo = peticion.method();

    const responder = (cuerpo: unknown, estado = 200) =>
      ruta.fulfill({
        status: estado,
        headers: { ...CABECERAS_CORS, "content-type": "application/json" },
        body: JSON.stringify(cuerpo),
      });

    if (metodo === "OPTIONS") {
      await ruta.fulfill({ status: 204, headers: CABECERAS_CORS });
      return;
    }

    // Solicitud del código: el frontend invoca la función edge
    // `auth-request-code` (Resend), no el correo predeterminado de Supabase.
    if (url.pathname === "/functions/v1/auth-request-code") {
      peticiones.otp += 1;
      peticiones.ultimoPayloadOtp = peticion.postDataJSON() as Record<string, unknown>;
      if (estadoOtp >= 400) {
        await responder({ error: mensajeErrorOtp }, estadoOtp);
        return;
      }
      await responder({ ok: true });
      return;
    }

    if (url.pathname === "/auth/v1/verify") {
      peticiones.verificacion += 1;
      const cuerpo = peticion.postDataJSON() as Record<string, unknown>;
      peticiones.ultimoPayloadVerificacion = cuerpo;
      if (!verificacionExitosa) {
        await responder(
          { code: 403, error_code: "otp_expired", msg: mensajeErrorVerificacion },
          403,
        );
        return;
      }
      await responder(sesionSimulada(String(cuerpo.email ?? "persona@ejemplo.com")));
      return;
    }

    if (url.pathname === "/auth/v1/logout") {
      await ruta.fulfill({ status: 204, headers: CABECERAS_CORS });
      return;
    }

    if (url.pathname === "/rest/v1/platform_identity") {
      peticiones.identidad += 1;
      if (!identidad) {
        await ruta.fulfill({
          status: 200,
          headers: { ...CABECERAS_CORS, "content-type": "application/json" },
          body: "",
        });
        return;
      }
      await responder(identidad);
      return;
    }

    if (url.pathname === "/rest/v1/profiles") {
      await responder({
        id: USUARIO_SIMULADO.id,
        role: "read_only",
        full_name: "Persona de Prueba",
      });
      return;
    }

    // Cualquier otra lectura/escritura de datos se resuelve vacía: el objetivo de
    // estas pruebas es el login, no los módulos que se cargan después.
    if (url.pathname.startsWith("/rest/v1/")) {
      await responder([]);
      return;
    }

    await responder({});
  });

  return peticiones;
}

/** Evita dependencias de red externas (Google Fonts) durante las pruebas. */
export async function bloquearFuentesExternas(page: Page) {
  await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, (ruta) => ruta.abort());
}

/** Deja el almacenamiento del navegador en un estado limpio y determinista. */
export async function prepararAlmacenamiento(page: Page, tema: "light" | "dark") {
  await page.addInitScript((temaElegido) => {
    localStorage.clear();
    localStorage.setItem("theme", temaElegido);
  }, tema);
}

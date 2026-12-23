/**
 * Guardia de regresión del acceso por código OTP (login sin magic link).
 *
 * Vía principal: el frontend pide el código a la función edge
 * `auth-request-code`, que genera el OTP de Auth con `generateLink`
 * (sin enviar el correo de Supabase) y lo manda SOLO por Resend, sin
 * enlaces. La verificación se mantiene con `verifyOtp({ type: "email" })`.
 *
 * Segunda capa: `supabase/templates/magic_link.html` (solo `{{ .Token }}`),
 * declarada en `[auth.email.template.magic_link]` de `supabase/config.toml`,
 * para que ningún `signInWithOtp` vuelva a mandar el enlace de fábrica.
 *
 * Historia: `signInWithOtp` envió magic link dos veces porque la plantilla
 * remota se revirtió, y la función de Resend existió solo en ramas sin
 * fusionar. Este test falla si se regresa a `signInWithOtp` para pedir el
 * código, si la función deja de usar Resend, o si la plantilla/configuración
 * versionadas se desincronizan.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vite-plus/test";

const RAIZ = process.cwd();
const PLANTILLA = resolve(RAIZ, "supabase/templates/magic_link.html");
const CONFIG = resolve(RAIZ, "supabase/config.toml");
const FUNCION = resolve(RAIZ, "supabase/functions/auth-request-code/index.ts");
const OPERACIONES = resolve(RAIZ, "src/hooks/useAuthOperations.ts");
const PAGINA_AUTH = resolve(RAIZ, "src/pages/Auth.tsx");

const html = readFileSync(PLANTILLA, "utf-8");
const toml = readFileSync(CONFIG, "utf-8");
const funcion = readFileSync(FUNCION, "utf-8");
const operaciones = readFileSync(OPERACIONES, "utf-8");
const paginaAuth = readFileSync(PAGINA_AUTH, "utf-8");

describe("plantilla de acceso OTP (magic_link)", () => {
  it("muestra el código con {{ .Token }}", () => {
    expect(html).toContain("{{ .Token }}");
  });

  it("no contiene el enlace de magic link", () => {
    expect(html).not.toContain("ConfirmationURL");
    expect(html).not.toContain("TokenHash");
    expect(html).not.toMatch(/<a\s+href/i);
  });

  it("indica la caducidad declarada en config.toml (otp_exp = 600)", () => {
    expect(toml).toMatch(/otp_exp\s*=\s*600/);
    expect(html).toContain("10 minutos");
  });
});

describe("configuración versionada del OTP", () => {
  it("declara la plantilla magic_link con el código de 8 dígitos", () => {
    expect(toml).toContain("[auth.email.template.magic_link]");
    expect(toml).toMatch(/otp_length\s*=\s*8/);
  });

  it("apunta content_path a la plantilla versionada", () => {
    const coincidencia = toml.match(/content_path\s*=\s*"([^"]*magic_link\.html)"/);
    expect(coincidencia).not.toBeNull();
    const ruta = coincidencia![1].replace(/^\.\//, "");
    expect(existsSync(resolve(RAIZ, ruta))).toBe(true);
  });
});

describe("solicitud del código vía Resend (vía principal)", () => {
  it("el frontend pide el código a la función edge, no a signInWithOtp", () => {
    expect(operaciones).toContain('functions.invoke');
    expect(operaciones).toContain('"auth-request-code"');
    expect(operaciones).not.toMatch(/\.auth\.signInWithOtp\s*\(/);
    // La verificación se mantiene con verifyOtp por correo.
    expect(operaciones).toContain("verifyOtp");
  });

  it("la función genera el OTP con generateLink y lo envía por Resend sin enlaces", () => {
    expect(funcion).toContain("generateLink");
    expect(funcion).toContain("email_otp");
    expect(funcion).toContain("resend.emails.send");
    expect(funcion).not.toContain("ConfirmationURL");
  });

  it("la pantalla de acceso acepta los 8 dígitos que emite generateLink", () => {
    // generateLink devuelve códigos de 8 dígitos; si el campo espera 6, el
    // botón nunca se habilita con el código real (bug ocurrido en producción).
    expect(paginaAuth).toContain("maxLength={8}");
    expect(paginaAuth).toContain("code.length !== 8");
  });

  it("declara la función edge pública en config.toml", () => {
    expect(toml).toContain("[functions.auth-request-code]");
    expect(toml).toMatch(/\[functions\.auth-request-code\][\s\S]*?verify_jwt\s*=\s*false/);
  });
});

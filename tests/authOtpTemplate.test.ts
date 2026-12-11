/**
 * Guardia de regresión del acceso por código OTP.
 *
 * `supabase.auth.signInWithOtp` envía un magic link por defecto: el tipo de
 * correo lo decide el contenido de la plantilla «Magic Link» del proyecto
 * remoto. Si esa plantilla vuelve a la de fábrica (`{{ .ConfirmationURL }}`),
 * el correo deja de traer el código de 6 dígitos y la pantalla de
 * verificación del login queda inutilizable (ya ocurrió dos veces).
 *
 * La corrección permanente vive en el repo:
 *  - `supabase/templates/magic_link.html` (solo `{{ .Token }}`, sin enlaces).
 *  - `[auth.email.template.magic_link]` en `supabase/config.toml`, que se
 *    aplica al proyecto con `supabase config push`.
 *
 * Este test falla si alguien regresa la plantilla al enlace o desincroniza
 * la configuración versionada.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vite-plus/test";

const RAIZ = process.cwd();
const PLANTILLA = resolve(RAIZ, "supabase/templates/magic_link.html");
const CONFIG = resolve(RAIZ, "supabase/config.toml");

const html = readFileSync(PLANTILLA, "utf-8");
const toml = readFileSync(CONFIG, "utf-8");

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
  it("declara la plantilla magic_link con el código de 6 dígitos", () => {
    expect(toml).toContain("[auth.email.template.magic_link]");
    expect(toml).toMatch(/otp_length\s*=\s*6/);
  });

  it("apunta content_path a la plantilla versionada", () => {
    const coincidencia = toml.match(/content_path\s*=\s*"([^"]*magic_link\.html)"/);
    expect(coincidencia).not.toBeNull();
    const ruta = coincidencia![1].replace(/^\.\//, "");
    expect(existsSync(resolve(RAIZ, ruta))).toBe(true);
  });
});

/**
 * Pruebas del chequeo de rol que protege las Edge Functions.
 *
 * El caso que las motiva: `verify_jwt = true` acepta la anon key porque es un
 * JWT firmado y público. Si no se mira el rol, `send-ticket-email` seguía siendo
 * un relay de correo abierto.
 */
import { describe, it, expect } from "vite-plus/test";
import { rolDelJwt, rolDelToken } from "../supabase/functions/_shared/jwt-role.ts";

/** Construye un JWT con el payload indicado (la firma no se usa aquí). */
function jwt(payload: Record<string, unknown>): string {
  const b64 = (obj: unknown) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.firma-simulada`;
}

describe("rolDelJwt", () => {
  it("reconoce un usuario autenticado", () => {
    expect(rolDelJwt(jwt({ role: "authenticated", sub: "abc" }))).toBe("authenticated");
  });

  it("reconoce el backend", () => {
    expect(rolDelJwt(jwt({ role: "service_role" }))).toBe("service_role");
  });

  it("identifica la anon key (pública: no autoriza nada por sí sola)", () => {
    expect(rolDelJwt(jwt({ role: "anon" }))).toBe("anon");
  });

  it("rechaza roles desconocidos", () => {
    expect(rolDelJwt(jwt({ role: "superuser" }))).toBeNull();
    expect(rolDelJwt(jwt({ role: 123 }))).toBeNull();
    expect(rolDelJwt(jwt({ sub: "sin-rol" }))).toBeNull();
  });

  it("rechaza tokens sin las tres partes", () => {
    expect(rolDelJwt("")).toBeNull();
    expect(rolDelJwt("solo-una-parte")).toBeNull();
    expect(rolDelJwt("dos.partes")).toBeNull();
  });

  it("rechaza un payload que no es JSON", () => {
    expect(rolDelJwt("aaa.bbbb.ccc")).toBeNull();
  });

  it("tolera base64url sin relleno", () => {
    // Payload corto: el relleno de '=' es necesario para que atob lo acepte.
    const token = jwt({ role: "anon" });
    expect(token.split(".")[1].endsWith("=")).toBe(false);
    expect(rolDelJwt(token)).toBe("anon");
  });
});

describe("rolDelToken", () => {
  const conCabecera = (valor: string) =>
    new Request("https://ejemplo.test/fn", { headers: { Authorization: valor } });

  it("lee el rol de la cabecera Bearer", () => {
    expect(rolDelToken(conCabecera(`Bearer ${jwt({ role: "authenticated" })}`))).toBe(
      "authenticated",
    );
  });

  it("acepta el esquema en minúsculas", () => {
    expect(rolDelToken(conCabecera(`bearer ${jwt({ role: "service_role" })}`))).toBe(
      "service_role",
    );
  });

  it("no confunde la ausencia de cabecera con un rol", () => {
    expect(rolDelToken(new Request("https://ejemplo.test/fn"))).toBeNull();
    expect(rolDelToken(conCabecera(""))).toBeNull();
  });

  it("rechaza basura en lugar de lanzar", () => {
    expect(rolDelToken(conCabecera("Bearer no-es-un-jwt"))).toBeNull();
  });
});

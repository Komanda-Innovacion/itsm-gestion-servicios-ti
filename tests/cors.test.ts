import { describe, expect, it } from "vite-plus/test";
import {
  evaluarCors,
  normalizarOrigenExacto,
  resolverConfigCors,
} from "../supabase/functions/_shared/cors.ts";

function request(method: string, origin?: string): Request {
  const headers: Record<string, string> = {};
  if (origin !== undefined) headers.Origin = origin;
  return new Request("https://funcion-staging.example/functions/v1/test", {
    method,
    headers,
  });
}

describe("CORS — compatibilidad producción/local y staging estricto", () => {
  it("sin ALLOWED_ORIGIN en producción/local conserva fallback histórico *", () => {
    const config = resolverConfigCors({});
    expect(config).toMatchObject({
      origenes: [],
      permitirCualquierOrigen: true,
      estricto: false,
      errorConfiguracion: null,
    });
    const resultado = evaluarCors(request("POST", "https://origen.example"), {});
    expect(resultado.bloqueada).toBe(false);
    expect(resultado.cabeceras["Access-Control-Allow-Origin"]).toBe("*");
    expect(resultado.cabeceras["Access-Control-Allow-Credentials"]).toBeUndefined();
  });

  it("ALLOWED_ORIGIN con un origen explícito devuelve solo ese origen", () => {
    const env = { ALLOWED_ORIGIN: "https://itsm.example.com" };
    const permitido = evaluarCors(request("POST", "https://itsm.example.com"), env);
    expect(permitido.bloqueada).toBe(false);
    expect(permitido.cabeceras["Access-Control-Allow-Origin"]).toBe("https://itsm.example.com");
    expect(permitido.cabeceras["Vary"]).toBe("Origin");
    expect(permitido.cabeceras["Access-Control-Allow-Methods"]).toBe("POST, OPTIONS");

    const ajeno = evaluarCors(request("POST", "https://otro.example.com"), env);
    expect(ajeno.bloqueada).toBe(false);
    expect(ajeno.cabeceras["Access-Control-Allow-Origin"]).toBeUndefined();
    expect(ajeno.cabeceras["Access-Control-Allow-Credentials"]).toBeUndefined();
  });

  it("admite orígenes múltiples separados por coma sin comodines", () => {
    const env = { ALLOWED_ORIGIN: "https://a.example.com, https://b.example.com" };
    const config = resolverConfigCors(env);
    expect(config.origenes).toEqual(["https://a.example.com", "https://b.example.com"]);
    expect(config.permitirCualquierOrigen).toBe(false);
    for (const origen of config.origenes) {
      const r = evaluarCors(request("POST", origen), env);
      expect(r.cabeceras["Access-Control-Allow-Origin"]).toBe(origen);
    }
    const ajeno = evaluarCors(request("POST", "https://c.example.com"), env);
    expect(ajeno.cabeceras["Access-Control-Allow-Origin"]).toBeUndefined();
  });

  it("en staging exige origen explícito y rechaza fallback * o vacío", () => {
    for (const env of [
      { APP_ENV: "staging" },
      { APP_ENV: "staging", ALLOWED_ORIGIN: "" },
      { APP_ENV: "staging", ALLOWED_ORIGIN: "*" },
      { APP_ENV: "staging", ALLOWED_ORIGIN: "https://ok.example.com,*" },
      { ENVIRONMENT: "staging", ALLOWED_ORIGIN: "*" },
    ]) {
      const config = resolverConfigCors(env);
      expect(config.estricto).toBe(true);
      expect(config.permitirCualquierOrigen).toBe(false);
      expect(config.errorConfiguracion).toBeTruthy();
      const r = evaluarCors(request("POST", "https://ok.example.com"), env);
      expect(r.bloqueada).toBe(true);
      expect(r.estado).toBe(503);
      expect(r.cabeceras["Access-Control-Allow-Origin"]).toBeUndefined();
    }
  });

  it("en staging con origen explícito permite solo el origen configurado", () => {
    const env = { APP_ENV: "staging", ALLOWED_ORIGIN: "https://staging-frontend.example.com" };
    const permitido = evaluarCors(request("OPTIONS", "https://staging-frontend.example.com"), env);
    expect(permitido.bloqueada).toBe(false);
    expect(permitido.cabeceras["Access-Control-Allow-Origin"]).toBe(
      "https://staging-frontend.example.com",
    );
    expect(permitido.cabeceras["Access-Control-Allow-Methods"]).toBe("POST, OPTIONS");
    expect(permitido.cabeceras["Access-Control-Allow-Headers"]).toContain("authorization");
    expect(permitido.cabeceras["Access-Control-Allow-Credentials"]).toBeUndefined();

    const ajenoPost = evaluarCors(request("POST", "https://otro.example.com"), env);
    expect(ajenoPost.bloqueada).toBe(true);
    expect(ajenoPost.estado).toBe(403);
    expect(ajenoPost.cabeceras["Access-Control-Allow-Origin"]).toBeUndefined();

    const ajenoOptions = evaluarCors(request("OPTIONS", "https://otro.example.com"), env);
    expect(ajenoOptions.bloqueada).toBe(true);
    expect(ajenoOptions.estado).toBe(403);

    const servidorSinOrigin = evaluarCors(request("POST"), env);
    expect(servidorSinOrigin.bloqueada).toBe(false);
    expect(servidorSinOrigin.cabeceras["Access-Control-Allow-Origin"]).toBe(
      "https://staging-frontend.example.com",
    );
  });

  it("permite desarrollo local explícito con loopback y rechaza http remoto", () => {
    expect(normalizarOrigenExacto("http://localhost:5173")).toBe("http://localhost:5173");
    expect(normalizarOrigenExacto("http://127.0.0.1:8080")).toBe("http://127.0.0.1:8080");
    expect(normalizarOrigenExacto("http://example.com")).toBeNull();
    expect(normalizarOrigenExacto("https://ok.example.com/ruta")).toBeNull();
    expect(normalizarOrigenExacto("https://ok.example.com?x=1")).toBeNull();
    expect(normalizarOrigenExacto("*")).toBeNull();

    const local = { APP_ENV: "development", ALLOWED_ORIGIN: "http://localhost:5173" };
    const r = evaluarCors(request("POST", "http://localhost:5173"), local);
    expect(r.bloqueada).toBe(false);
    expect(r.cabeceras["Access-Control-Allow-Origin"]).toBe("http://localhost:5173");

    const invalido = resolverConfigCors({ ALLOWED_ORIGIN: "http://remoto.example.com" });
    expect(invalido.errorConfiguracion).toBeTruthy();
    expect(invalido.permitirCualquierOrigen).toBe(false);
  });
});

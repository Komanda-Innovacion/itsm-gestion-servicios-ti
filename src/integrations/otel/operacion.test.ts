import { describe, it, expect } from "vite-plus/test";
import { describirOperacion, esTelemetriaTercera } from "./operacion";
import { resolverUrlTracesOtlp } from "./config";

const BASE = "https://TU_PROYECTO.supabase.co";

describe("describirOperacion", () => {
  it("normaliza las tablas de PostgREST", () => {
    const resultado = describirOperacion(`${BASE}/rest/v1/tickets?select=id&order=created_at`);
    expect(resultado.operation).toBe("tickets");
    expect(resultado.tipo).toBe("supabase");
    expect(resultado.recurso).toBe("tickets");
  });

  it("distingue las funciones RPC", () => {
    const resultado = describirOperacion(`${BASE}/rest/v1/rpc/ticket_stats`);
    expect(resultado.operation).toBe("rpc:ticket_stats");
    expect(resultado.recurso).toBe("ticket_stats");
  });

  it("normaliza las Edge Functions", () => {
    const resultado = describirOperacion(`${BASE}/functions/v1/ai-chat`);
    expect(resultado.operation).toBe("edge:ai-chat");
    expect(resultado.tipo).toBe("edge");
  });

  it("normaliza las operaciones de Auth", () => {
    const resultado = describirOperacion(`${BASE}/auth/v1/token?grant_type=password`);
    expect(resultado.operation).toBe("auth:token");
  });

  it("normaliza Storage con el bucket", () => {
    const resultado = describirOperacion(`${BASE}/storage/v1/object/adjuntos/factura.pdf`);
    expect(resultado.operation).toBe("storage:adjuntos");
  });

  it("no filtra los parámetros de la URL en la etiqueta", () => {
    const primera = describirOperacion(`${BASE}/rest/v1/assets?select=*`);
    const segunda = describirOperacion(`${BASE}/rest/v1/assets?select=id&limit=10`);
    expect(primera.operation).toBe(segunda.operation);
  });

  it("etiqueta las rutas del propio origen de la app", () => {
    const resultado = describirOperacion("/assets/logo.png");
    expect(resultado.operation).toBe("app/assets/logo.png");
  });

  it("degrada con seguridad ante una URL sin esquema ni ruta", () => {
    const resultado = describirOperacion("");
    expect(resultado.operation).toBe("app");
  });
});

describe("esTelemetriaTercera", () => {
  it("detecta las peticiones de Userback y Vercel Insights", () => {
    expect(esTelemetriaTercera("https://events.userback.io/e/abc")).toBe(true);
    expect(esTelemetriaTercera("https://app.example.com/_vercel/insights/view")).toBe(true);
    expect(esTelemetriaTercera(null, "events.userback.io/e")).toBe(true);
  });

  it("no marca las peticiones propias de la aplicación", () => {
    expect(esTelemetriaTercera(`${BASE}/rest/v1/tickets`, "tickets")).toBe(false);
    expect(esTelemetriaTercera(null, null)).toBe(false);
  });
});

describe("resolverUrlTracesOtlp", () => {
  it("añade el sufijo de trazas cuando falta", () => {
    expect(resolverUrlTracesOtlp("http://localhost:4318")).toBe("http://localhost:4318/v1/traces");
  });

  it("no duplica el sufijo si ya está presente", () => {
    expect(resolverUrlTracesOtlp("http://localhost:4318/v1/traces")).toBe(
      "http://localhost:4318/v1/traces",
    );
  });

  it("devuelve undefined sin endpoint configurado", () => {
    expect(resolverUrlTracesOtlp(undefined)).toBeUndefined();
    expect(resolverUrlTracesOtlp("  ")).toBeUndefined();
  });
});

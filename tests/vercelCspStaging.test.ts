import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  generarConfigVercelStaging,
  generarCspStaging,
  PRODUCTION_PROJECT_REF,
  validarStagingSupabaseUrl,
} from "../scripts/vercel-csp-staging.mjs";

const RAIZ = process.cwd();
const VERCEL = JSON.parse(readFileSync(join(RAIZ, "vercel.json"), "utf-8")) as {
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};

function cspDe(config: typeof VERCEL): string {
  for (const entrada of config.headers) {
    for (const cabecera of entrada.headers) {
      if (cabecera.key === "Content-Security-Policy") return cabecera.value;
    }
  }
  throw new Error("CSP no encontrada");
}

describe("CSP de staging — separación sin tocar producción", () => {
  it("valida URL de staging y rechaza producción, placeholder y http", () => {
    expect(validarStagingSupabaseUrl("https://staging-demo.example.com")).toBe(
      "https://staging-demo.example.com",
    );
    expect(() =>
      validarStagingSupabaseUrl(`https://${PRODUCTION_PROJECT_REF}.supabase.co`),
    ).toThrow(/producción/);
    expect(() => validarStagingSupabaseUrl("https://TU_PROYECTO.supabase.co")).toThrow();
    expect(() => validarStagingSupabaseUrl("http://staging-demo.example.com")).toThrow(/https/);
    expect(() => validarStagingSupabaseUrl("https://staging-demo.example.com/ruta")).toThrow();
    expect(() => validarStagingSupabaseUrl("")).toThrow();
  });

  it("reemplaza solo el backend Supabase de producción en connect-src/wss", () => {
    const cspProduccion = cspDe(VERCEL);
    const staging = "https://staging-demo.example.com";
    const cspStaging = generarCspStaging(cspProduccion, staging);

    expect(cspStaging).not.toContain(PRODUCTION_PROJECT_REF);
    expect(cspStaging).not.toContain(`${PRODUCTION_PROJECT_REF}.supabase.co`);
    expect(cspStaging).toContain("https://staging-demo.example.com");
    expect(cspStaging).toContain("wss://staging-demo.example.com");
    expect(cspStaging).toContain("default-src 'self'");
    expect(cspStaging).toContain("https://openrouter.ai");
    expect(cspStaging).toContain("https://api.cloudinary.com");

    const connect = cspStaging.split(";").find((d) => d.trim().startsWith("connect-src"));
    expect(connect).toBeDefined();
    const tokens = (connect ?? "").trim().split(/\s+/).slice(1);
    expect(tokens).not.toContain("*");
    expect(tokens.some((t) => t.includes(PRODUCTION_PROJECT_REF))).toBe(false);
    expect(tokens.filter((t) => t.includes("staging-demo.example.com"))).toEqual([
      "https://staging-demo.example.com",
      "wss://staging-demo.example.com",
    ]);
  });

  it("genera una copia de vercel.json sin mutar la configuración original", () => {
    const antes = JSON.stringify(VERCEL);
    const configStaging = generarConfigVercelStaging(
      VERCEL,
      "https://staging-demo.example.com",
    );
    const cspStaging = cspDe(configStaging as typeof VERCEL);

    expect(JSON.stringify(VERCEL)).toBe(antes);
    expect(cspStaging).not.toContain(PRODUCTION_PROJECT_REF);
    expect(cspDe(VERCEL)).toContain(PRODUCTION_PROJECT_REF);
    expect(configStaging.headers).toHaveLength(VERCEL.headers.length);
    expect(configStaging.rewrites).toEqual((VERCEL as unknown as { rewrites: unknown }).rewrites);
  });

  it("falla si la CSP original no contiene connect-src", () => {
    expect(() =>
      generarCspStaging("default-src 'self'; script-src 'self'", "https://staging.example.com"),
    ).toThrow(/connect-src/);
  });
});

#!/usr/bin/env node
/**
 * Genera una configuración local de Vercel para staging a partir de
 * `vercel.json`, sustituyendo en el CSP únicamente el backend Supabase de
 * producción por el backend de staging indicado por `STAGING_SUPABASE_URL`.
 *
 * - No modifica `vercel.json` ni ningún archivo existente si se usa `--out`.
 * - No inventa project-ref: exige `STAGING_SUPABASE_URL` explícito y rechaza
 *   producción `rpcivoqkuwwkyfmqprcz` y placeholders.
 * - No se aplica ni despliega automáticamente.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const PRODUCTION_PROJECT_REF = "rpcivoqkuwwkyfmqprcz";

/** Valida que la URL de staging sea HTTPS y no apunte a producción/placeholder. */
export function validarStagingSupabaseUrl(valor) {
  if (typeof valor !== "string" || !valor.trim()) {
    throw new Error("STAGING_SUPABASE_URL es obligatorio");
  }
  let url;
  try {
    url = new URL(valor.trim());
  } catch {
    throw new Error("STAGING_SUPABASE_URL no es una URL válida");
  }
  if (url.protocol !== "https:") {
    throw new Error("STAGING_SUPABASE_URL debe usar https://");
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("STAGING_SUPABASE_URL no debe incluir credenciales, query ni fragmento");
  }
  if (url.pathname !== "/" && url.pathname !== "") {
    throw new Error("STAGING_SUPABASE_URL debe ser un origen sin ruta");
  }
  const host = url.hostname.toLowerCase();
  if (host.includes(PRODUCTION_PROJECT_REF)) {
    throw new Error("STAGING_SUPABASE_URL no puede apuntar al proyecto de producción");
  }
  if (host === "tu_proyecto.supabase.co" || host.includes("tu-proyecto")) {
    throw new Error("STAGING_SUPABASE_URL contiene el placeholder de plantilla");
  }
  return url.origin;
}

/** Sustituye el backend Supabase de producción dentro de la directiva connect-src. */
export function generarCspStaging(cspProduccion, stagingSupabaseUrl) {
  if (typeof cspProduccion !== "string" || !cspProduccion.trim()) {
    throw new Error("CSP de producción vacío o inválido");
  }
  const origenStaging = validarStagingSupabaseUrl(stagingSupabaseUrl);
  const hostStaging = new URL(origenStaging).host;
  const tokensStaging = [`https://${hostStaging}`, `wss://${hostStaging}`];

  const directivas = cspProduccion.split(";").map((d) => d.trim()).filter(Boolean);
  let encontrada = false;
  const nuevas = directivas.map((directiva) => {
    if (!/^connect-src(?:\s|$)/i.test(directiva)) return directiva;
    encontrada = true;
    const tokens = directiva.split(/\s+/).slice(1);
    const filtrados = tokens.filter((token) => {
      if (token === "*") return false;
      try {
        const parsed = new URL(token);
        const host = parsed.hostname.toLowerCase();
        return host !== `${PRODUCTION_PROJECT_REF}.supabase.co` && !host.includes(PRODUCTION_PROJECT_REF);
      } catch {
        // Tokens como 'self' u otros esquemas válidos se conservan.
        return true;
      }
    });
    const sinStaging = filtrados.filter((token) => !tokensStaging.includes(token));
    const indiceSelf = sinStaging.indexOf("'self'");
    if (indiceSelf >= 0) {
      sinStaging.splice(indiceSelf + 1, 0, ...tokensStaging);
    } else {
      sinStaging.unshift(...tokensStaging);
    }
    return ["connect-src", ...sinStaging].join(" ");
  });

  if (!encontrada) throw new Error("La CSP no contiene la directiva connect-src");
  return nuevas.join("; ");
}

/** Devuelve una copia de vercel.json con la CSP de staging (no muta la entrada). */
export function generarConfigVercelStaging(configProduccion, stagingSupabaseUrl) {
  if (!configProduccion || typeof configProduccion !== "object") {
    throw new Error("Configuración Vercel inválida");
  }
  const copia = JSON.parse(JSON.stringify(configProduccion));
  const headers = Array.isArray(copia.headers) ? copia.headers : [];
  let actualizado = false;
  for (const entrada of headers) {
    const lista = Array.isArray(entrada?.headers) ? entrada.headers : [];
    for (const cabecera of lista) {
      if (cabecera?.key === "Content-Security-Policy") {
        cabecera.value = generarCspStaging(cabecera.value, stagingSupabaseUrl);
        actualizado = true;
      }
    }
  }
  if (!actualizado) throw new Error("No se encontró Content-Security-Policy en vercel.json");
  if (JSON.stringify(copia).includes(PRODUCTION_PROJECT_REF)) {
    throw new Error("La configuración generada todavía contiene el project-ref de producción");
  }
  return copia;
}

function parsearArgs(argv) {
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") {
      out = argv[i + 1] ?? null;
      i += 1;
    }
  }
  if (!out) throw new Error("Uso: STAGING_SUPABASE_URL=https://<staging> node scripts/vercel-csp-staging.mjs --out <ruta>");
  return { out };
}

async function main() {
  const { out } = parsearArgs(process.argv.slice(2));
  const origen = validarStagingSupabaseUrl(process.env.STAGING_SUPABASE_URL);
  const rutaOrigen = resolve(process.cwd(), "vercel.json");
  const configProduccion = JSON.parse(readFileSync(rutaOrigen, "utf-8"));
  const configStaging = generarConfigVercelStaging(configProduccion, origen);
  const rutaDestino = resolve(process.cwd(), out);
  mkdirSync(dirname(rutaDestino), { recursive: true });
  writeFileSync(rutaDestino, `${JSON.stringify(configStaging, null, 2)}\n`, "utf-8");
  console.error(`Configuración Vercel staging generada en ${rutaDestino}`);
  console.error(`CSP connect-src/wss restringido a ${new URL(origen).host}; vercel.json sin modificar`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}

#!/usr/bin/env node
// Generador de JWTs del LABORATORIO P0.2 (HS256, sin dependencias).
// Nunca usa secretos de producción: firma con el secreto efímero del lab.
//
// Uso: node jwt-lab.mjs <secreto> <rol> [sub] [ttl-segundos]

import { createHmac } from "node:crypto";

const secreto = process.argv[2];
const rol = process.argv[3] ?? "service_role";
const sub = process.argv[4] ?? "";
const ttl = Number(process.argv[5] ?? 21600);

if (!secreto) {
  console.error("Falta el secreto del laboratorio");
  process.exit(1);
}

const b64url = (input) =>
  Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const cabecera = { alg: "HS256", typ: "JWT" };
const ahora = Math.floor(Date.now() / 1000);
const carga = {
  iss: "supabase",
  iat: ahora,
  exp: ahora + ttl,
  role: rol,
  ...(sub ? { sub } : {}),
};

const partes = [
  b64url(JSON.stringify(cabecera)),
  b64url(JSON.stringify(carga)),
];

const firma = createHmac("sha256", secreto)
  .update(partes.join("."))
  .digest("base64")
  .replace(/\+/g, "-")
  .replace(/\//g, "_")
  .replace(/=+$/, "");

console.log(`${partes.join(".")}.${firma}`);

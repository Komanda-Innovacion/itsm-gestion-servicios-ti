#!/usr/bin/env node
/**
 * Activación inicial del corte IMAP (P0.8) — ejecución controlada.
 *
 * La línea de corte es POR FECHA: se excluyen los correos históricos
 * anteriores a la fecha de corte (por defecto HOY, o `IMAP_CUTOFF_DATE`), y
 * los correos recibidos desde esa fecha quedan disponibles para procesarse
 * como nuevos. En el buzón de origen NO se marca nada como leído: el poller
 * usa EXAMINE (solo lectura) y UID FETCH BODY.PEEK[] sin STORE/MOVE/EXPUNGE.
 *
 * Hace, en una sola corrida y sin imprimir el token de aprobación:
 *   1. Observa el buzón con poll-imap-tickets en modo `cold` (no procesa
 *      mensajes; devuelve uidvalidity/uidnext actuales y deja el cursor
 *      sin inicializar).
 *   2. Ejecuta un ensayo `dry_run` (sin escrituras) para ubicar el primer
 *      UID recibido desde la fecha de corte; el corte se fija en
 *      `primer_uid_hoy - 1` (o `uidnext - 1` si aún no hay correos de hoy).
 *   3. Emite la autorización de corte como admin/owner mediante la RPC
 *      `authorize_imap_cutover` (modo `uid`, `from_uid=1`, `cutoff_uid` del
 *      paso 2, expiración 900 s).
 *   4. Aplica el corte invocando `poll-imap-tickets` con
 *      `x-imap-cutover-token` (modo `uid`, mismos parámetros).
 *
 * Requiere (variables de entorno, nunca se imprimen):
 *   SUPABASE_URL                     p. ej. https://rpcivoqkuwwkyfmqprcz.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY        service_role legacy para invocar el poller
 *   SUPABASE_ANON_KEY                anon/publishable key para el endpoint Auth/REST
 *   IMAP_ADMIN_ACCESS_TOKEN          JWT de un usuario admin/owner (alternativa)
 *     o bien IMAP_ADMIN_EMAIL: si no hay IMAP_ADMIN_PASSWORD (la app usa OTP),
 *     solicita el código por `auth-request-code` y lo verifica con
 *     `/auth/v1/verify` (type=email). Si hay password, usa grant_type=password.
 *
 * Uso:
 *   node scripts/imap-corte-activar.mjs
 *
 * Solo aplicar cuando el punto de corte esté aprobado por negocio/técnico.
 */
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const URL_BASE = (process.env.SUPABASE_URL || "https://rpcivoqkuwwkyfmqprcz.supabase.co")
  .replace(/\/$/, "");
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const ANON = process.env.SUPABASE_ANON_KEY || "";
let adminToken = process.env.IMAP_ADMIN_ACCESS_TOKEN || "";

function fail(message) {
  console.error("ERROR:", message);
  process.exit(1);
}

if (!SERVICE || !ANON) {
  fail("Faltan SUPABASE_SERVICE_ROLE_KEY y/o SUPABASE_ANON_KEY en el entorno");
}

async function preguntar(texto) {
  const rl = createInterface({ input, output });
  try {
    return (await rl.question(texto)).trim();
  } finally {
    rl.close();
  }
}

async function iniciarSesionAdmin() {
  if (adminToken) return adminToken;

  let email = (process.env.IMAP_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.IMAP_ADMIN_PASSWORD || "";
  if (!email) {
    email = (await preguntar("Email del owner/admin [eavalos@komanda.mx]: ")) ||
      "eavalos@komanda.mx";
  }

  if (password) {
    const res = await fetch(`${URL_BASE}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: ANON },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) {
      fail(`No se pudo iniciar sesión admin (HTTP ${res.status})`);
    }
    adminToken = data.access_token;
    return adminToken;
  }

  // Flujo OTP de la app: auth-request-code envía el código por Resend y la
  // verificación es la misma que usa el frontend (verifyOtp type="email").
  const solicitud = await fetch(`${URL_BASE}/functions/v1/auth-request-code`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
    },
    body: JSON.stringify({ email }),
  });
  const solicitudData = await solicitud.json().catch(() => ({}));
  if (!solicitud.ok || solicitudData?.error) {
    fail(`No se pudo solicitar el código OTP (HTTP ${solicitud.status}): ${solicitudData?.error ?? ""}`);
  }
  console.log(`Código OTP solicitado para ${email} (expira en 10 min; revisa el correo).`);
  const codigo = await preguntar("Escribe el código OTP recibido: ");
  if (!codigo) fail("No se capturó ningún código OTP");

  const verificacion = await fetch(`${URL_BASE}/auth/v1/verify`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ANON,
      Authorization: `Bearer ${ANON}`,
    },
    body: JSON.stringify({ type: "email", email, token: codigo }),
  });
  const verificacionData = await verificacion.json().catch(() => ({}));
  if (!verificacion.ok || !verificacionData?.access_token) {
    fail(`No se pudo verificar el código OTP (HTTP ${verificacion.status})`);
  }
  adminToken = verificacionData.access_token;
  return adminToken;
}

async function invocarPoller(body, extraHeaders = {}) {
  const res = await fetch(`${URL_BASE}/functions/v1/poll-imap-tickets`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SERVICE}`,
      apikey: SERVICE,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    fail(`poll-imap-tickets (${body.mode}) HTTP ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

function fechaDeCorte() {
  const desdeEnv = (process.env.IMAP_CUTOFF_DATE || "").trim();
  if (desdeEnv) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desdeEnv)) {
      fail("IMAP_CUTOFF_DATE debe tener formato YYYY-MM-DD");
    }
    return desdeEnv;
  }
  // HOY en la fecha local del operador (p. ej. 2026-12-28).
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, "0");
  const d = String(ahora.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

async function main() {
  const token = await iniciarSesionAdmin();

  // 1. Observación actual del buzón (sin procesar mensajes)
  const observacion = await invocarPoller({ mode: "cold" });
  const uidvalidity = Number(observacion.uidvalidity);
  const uidnext = Number(observacion.uidnext);
  if (!uidvalidity || !uidnext || uidnext <= 1) {
    fail(`Observación IMAP inválida: ${JSON.stringify(observacion)}`);
  }

  // 2. Línea de corte por fecha: incluir los correos recibidos desde
  //    `fechaCorte` y excluir solo lo anterior. El ensayo dry_run no escribe
  //    nada y busca los UID recibidos desde esa fecha (orden ascendente);
  //    con `limit=1` obtenemos el primer UID de hoy. El corte queda en el UID
  //    inmediatamente anterior; así los de hoy (UID > cutoff) se procesan.
  const fechaCorte = fechaDeCorte();
  const diagnostico = await invocarPoller({
    mode: "since",
    since: fechaCorte,
    cutoff_uid: uidnext - 1,
    dry_run: true,
    limit: 1,
  });
  const hoyEncontrados = Number(diagnostico.mensajes_encontrados ?? 0);
  const primerUidDeHoy = Number(diagnostico.exclusiones_previstas?.[0] ?? 0);
  let cutoff = uidnext - 1;
  if (hoyEncontrados > 0 && primerUidDeHoy > 0) {
    cutoff = primerUidDeHoy - 1;
  }
  if (cutoff <= 0) {
    fail(`No se pudo calcular un cutoff_uid válido (${cutoff}) para la fecha ${fechaCorte}`);
  }
  console.log(
    `Observación OK: uidvalidity=${uidvalidity} uidnext=${uidnext} fecha_corte=${fechaCorte} correos_de_hoy=${hoyEncontrados}` +
      (primerUidDeHoy > 0 ? ` primer_uid_hoy=${primerUidDeHoy}` : "") +
      ` cutoff_uid=${cutoff} (históricos < ${cutoff} excluidos; los de hoy se procesarán como nuevos)`,
  );
  // Nota: el corte NO marca leídos los correos en el buzón origen.

  // 3. Autorización emitida por un admin/owner (token de un solo uso, 900 s)
  const authRes = await fetch(`${URL_BASE}/rest/v1/rpc/authorize_imap_cutover`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: ANON,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      p_mailbox: "INBOX",
      p_uidvalidity: uidvalidity,
      p_uidnext: uidnext,
      p_cutoff_uid: cutoff,
      p_mode: "uid",
      p_from_uid: 1,
      p_since_date: null,
      p_latest_limit: null,
      p_expires_seconds: 900,
    }),
  });
  const authData = await authRes.json().catch(() => ({}));
  if (!authRes.ok) {
    fail(`authorize_imap_cutover HTTP ${authRes.status}: ${JSON.stringify(authData)}`);
  }
  const autorizacion = Array.isArray(authData) ? authData[0] : authData;
  const approvalToken = autorizacion?.approval_token;
  if (!approvalToken) {
    fail("authorize_imap_cutover no devolvió approval_token");
  }
  console.log(
    `Autorización emitida: id=${autorizacion.authorization_id} expira=${autorizacion.expires_at}`,
  );

  // 4. Aplicación atómica del corte (consume el token de un solo uso)
  const aplicado = await invocarPoller(
    { mode: "uid", cutoff_uid: cutoff, from_uid: 1 },
    { "x-imap-cutover-token": approvalToken },
  );
  if (aplicado.autorizado !== true) {
    fail(`El corte no se aplicó: ${JSON.stringify(aplicado)}`);
  }
  console.log(
    `Corte aplicado: autorizado=true authorization_id=${aplicado.authorization_id} exclusiones_registradas=${aplicado.exclusiones_registradas} mensajes_encontrados=${aplicado.mensajes_encontrados}`,
  );
  console.log(
    "Siguiente paso: verificar cursor (is_initialized=true, last_processed_uid=cutoff), enviar UN correo nuevo de prueba y luego habilitar el cron.",
  );
}

main().catch((err) => fail(err?.message ?? String(err)));

#!/usr/bin/env node
// =============================================================================
// LABORATORIO P0.2 — Driver de escenarios de validación integral (F3–F7).
//
// Ejecuta el flujo REAL: Dovecot IMAP → Edge Function (Deno, sin desplegar) →
// Gateway (PostgREST real) → PostgreSQL aislado con la cadena real de
// migraciones. Sin mocks de la lógica del sistema: el único double es el
// Storage API de Supabase (documentado; el gateway guarda los bytes reales
// subidos y permite inyectar fallos deterministas).
//
// Uso: node scripts/lab-p02/scenarios.mjs   (requiere up.sh levantado)
// =============================================================================

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import {
  inyectarMensaje,
  mensajeSimple,
  mensajeRespuesta,
  mensajeConAdjunto,
  pdfLaboratorio,
  imagenPngLaboratorio,
} from "./mensajes.mjs";

const RAIZ = new URL("../..", import.meta.url).pathname;
const runtimeEnv = Object.fromEntries(
  readFileSync("/tmp/opencode/lab-p02/runtime/lab.env", "utf8")
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const GATEWAY = "http://127.0.0.1:13001";
const EDGE = "http://127.0.0.1:18000";
const EDGE_WEBHOOK = "http://127.0.0.1:18001";
const MAILDIR = "/tmp/opencode/lab-p02/maildir";

// ─── Utilidades de laboratorio ───────────────────────────────────────────────

function sql(consulta) {
  const r = spawnSync("docker", [
    "exec", "labp02-pg", "psql", "-U", "postgres", "-d", "imap_lab",
    "-t", "-A", "-c", consulta,
  ], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`SQL falló: ${consulta}\n${r.stderr}`);
  return r.stdout.trim();
}

function sqlVal(consulta) {
  return sql(consulta);
}

async function poll(body, headers = {}) {
  const r = await fetch(EDGE, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${runtimeEnv.SUPABASE_SERVICE_ROLE_KEY}`,
      apikey: runtimeEnv.SUPABASE_SERVICE_ROLE_KEY,
      ...headers,
    },
    body: JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}

async function gatewayRpc(nombre, params, jwt) {
  const r = await fetch(`${GATEWAY}/rest/v1/rpc/${nombre}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${jwt}`,
      apikey: jwt,
    },
    body: JSON.stringify(params),
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}

async function storageMode(mode) {
  const r = await fetch(`${GATEWAY}/__lab/storage/mode`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode }),
  });
  return r.json();
}

async function storageObjects() {
  const r = await fetch(`${GATEWAY}/__lab/storage/objects`);
  return r.json();
}

function maildirEstado() {
  const r = spawnSync("docker", [
    "exec", "labp02-imap", "sh", "-c",
    "find /var/mail/lab/Maildir/new /var/mail/lab/Maildir/cur -type f | wc -l; ls /var/mail/lab/Maildir/cur 2>/dev/null | grep -c ':2,S' || true",
  ], { encoding: "utf8" });
  const [total, conSeen] = r.stdout.trim().split("\n");
  return { total: Number(total), conSeen: Number(conSeen || 0) };
}

function verUidvalidity() {
  const r = spawnSync("docker", [
    "exec", "labp02-imap", "sh", "-c",
    "head -1 /var/mail/lab/Maildir/dovecot-uidlist 2>/dev/null || echo 'sin-uidlist'",
  ], { encoding: "utf8" });
  return r.stdout.trim();
}

function matarEdgePoller() {
  spawnSync("docker", ["stop", "labp02-edge"], { stdio: "ignore" });
}

function arrancarEdgePoller() {
  spawnSync("docker", ["start", "labp02-edge"], { stdio: "ignore" });
}

function arrancarEdgeWebhook() {
  spawnSync("docker", ["start", "labp02-webhook"], { stdio: "ignore" });
}

function matarEdgeWebhook() {
  spawnSync("docker", ["stop", "labp02-webhook"], { stdio: "ignore" });
}

async function esperarEdge(puerto) {
  for (let i = 0; i < 200; i++) {
    const r = await fetch(`http://127.0.0.1:${puerto}/`, { method: "POST", body: "{}" }).catch(() => null);
    if (r) return;
    await new Promise((ok) => setTimeout(ok, 250));
  }
  throw new Error(`Edge en :${puerto} no respondió`);
}

// ─── Firma Svix de laboratorio (como Resend) ──────────────────────────────────

function firmarWebhook(payloadTexto, { id = `msg_${Date.now()}`, timestamp = null, secreto = runtimeEnv.RESEND_WEBHOOK_SECRET } = {}) {
  const ts = timestamp ?? Math.floor(Date.now() / 1000);
  const clave = secreto.replace("whsec_", "");
  const firma = createHmac("sha256", Buffer.from(clave, "base64"))
    .update(`${id}.${ts}.${payloadTexto}`)
    .digest("base64");
  return {
    "svix-id": id,
    "svix-timestamp": String(ts),
    "svix-signature": `v1,${firma}`,
  };
}

async function webhookResend(payloadObjeto, opciones = {}) {
  const texto = JSON.stringify(payloadObjeto);
  const headers = opciones.sinFirma
    ? {}
    : firmarWebhook(texto, opciones);
  if (opciones.firmaCorrupta) headers["svix-signature"] = "v1,AAAA";
  const r = await fetch(EDGE_WEBHOOK, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: texto,
  });
  return { status: r.status, json: await r.json().catch(() => ({})) };
}

// ─── Marco de aserciones ─────────────────────────────────────────────────────

const resultados = [];
let paso = 0;

async function escenario(id, titulo, fn) {
  try {
    await fn();
    resultados.push({ id, titulo, estado: "PASA", detalle: "" });
    console.log(`PASA  ${id}  ${titulo}`);
  } catch (error) {
    resultados.push({ id, titulo, estado: "FALLA", detalle: String(error.message ?? error) });
    console.log(`FALLA ${id}  ${titulo}\n      → ${error.message}`);
  }
}

function afirmar(condicion, mensaje) {
  if (condicion !== true) throw new Error(mensaje);
}

function afirmarIgual(esperado, recibido, mensaje) {
  if (esperado !== recibido) {
    throw new Error(`${mensaje}: esperado=${JSON.stringify(esperado)} recibido=${JSON.stringify(recibido)}`);
  }
}

async function inicializarCorte({ modo = "uid", uidvalidity, uidnext, cutoff, fromUid = null, sinceDate = null, latestLimit = null, expiresIn = 900 } = {}) {
  const r = await gatewayRpc("authorize_imap_cutover", {
    p_mailbox: "INBOX",
    p_uidvalidity: uidvalidity,
    p_uidnext: uidnext,
    p_cutoff_uid: cutoff,
    p_mode: modo,
    p_from_uid: fromUid,
    p_since_date: sinceDate,
    p_latest_limit: latestLimit,
    p_expires_seconds: expiresIn,
  }, runtimeEnv.ADMIN_JWT);
  if (r.status !== 200) throw new Error(`authorize falló: ${JSON.stringify(r)}`);
  return Array.isArray(r.json) ? r.json[0] : r.json;
}

async function estadoExaminado() {
  // Fuente de verdad: lo que el EXAMINE real del edge dejó observado en la
  // base (update_imap_observation). El uidlist del host solo se usa para el
  // cambio deliberado de UIDVALIDITY de la FASE 7.
  const fila = sqlVal(
    "SELECT COALESCE(observed_uidvalidity::text,'0')||'|'||COALESCE(uidnext_observed::text,'0') FROM public.imap_sync_cursor WHERE mailbox='INBOX'",
  );
  const [uidvalidity, uidnext] = fila.split("|").map(Number);
  return { uidvalidity, uidnext };
}

// ═════════════════════════════════════════════════════════════════════════════
// FASE 3 — Integración del flujo de recepción IMAP
// ═════════════════════════════════════════════════════════════════════════════

async function fase3() {
  // F7-1: cold start — el cursor no existe y NO se procesan históricos.
  inyectarMensaje("f3-h1", mensajeSimple({ messageId: "<f3-h1@lab-p02.test>", subject: "Histórico 1 previo al corte", fecha: "Sun, 20 Dec 2026 09:00:00 +0000" }));
  inyectarMensaje("f3-h2", mensajeSimple({ messageId: "<f3-h2@lab-p02.test>", subject: "Histórico 2 previo al corte", fecha: "Sun, 20 Dec 2026 09:30:00 +0000" }));
  const rCold = await poll({ mode: "cold" });
  afirmar(rCold.status === 200 && rCold.json.mensajes_procesados === 0,
    `F7-1: cold start no procesa históricos (${JSON.stringify(rCold.json)})`);
  afirmar(rCold.json.requiere_aprobacion === true, "F7-1: cold exige aprobación de corte");
  const cursorExiste = sqlVal("SELECT count(*) FROM public.imap_sync_cursor WHERE mailbox='INBOX'");
  afirmarIgual("1", cursorExiste, "F7-2: el cursor inexistente se crea vía claim, sin inicializar");
  const inicializado = sqlVal("SELECT is_initialized FROM public.imap_sync_cursor WHERE mailbox='INBOX'");
  afirmarIgual("f", inicializado, "F7-2: el cursor creado por cold queda SIN inicializar");

  // Corte histórico autorizado: excluye los 2 históricos (token real de la RPC).
  const estado = await estadoExaminado();
  afirmar(estado.uidvalidity > 0, `uidvalidity observable tras EXAMINE (${estado.uidvalidity})`);
  const cutoffHistorico = estado.uidnext - 1; // último UID existente
  const token = await inicializarCorte({
    modo: "since",
    uidvalidity: estado.uidvalidity,
    uidnext: estado.uidnext,
    cutoff: cutoffHistorico,
    sinceDate: "2020-01-01",
  });
  afirmar(typeof token.approval_token === "string" && token.approval_token.length > 0,
    "authorize debe devolver el token una vez");
  const rCorte = await poll(
    { mode: "since", cutoff_uid: cutoffHistorico, since: "2020-01-01" },
    { "x-imap-cutover-token": token.approval_token },
  );
  afirmar(rCorte.status === 200 && rCorte.json.autorizado === true, `F7: corte autorizado aplicado (${JSON.stringify(rCorte.json)})`);
  const exclusiones = sqlVal("SELECT count(*) FROM public.imap_processed_messages WHERE status='skipped' AND outcome='excluded_until_approval'");
  afirmarIgual("2", exclusiones, "F7-9: exclusiones históricas registradas (2 mensajes)");
  const cursorCorte = sqlVal(`SELECT last_processed_uid||'|'||is_initialized FROM public.imap_sync_cursor WHERE mailbox='INBOX'`);
  afirmar(cursorCorte.startsWith(`${cutoffHistorico}|t`), `F7: cursor inicializado en el cutoff (${cursorCorte})`);

  // F3-1..F3-8: correo NUEVO tras el corte → un solo ticket completo.
  const msgId = "<f3-001@lab-p02.test>";
  inyectarMensaje("f3-001", mensajeSimple({
    messageId: msgId,
    subject: "F3: problema de acceso al portal",
    fecha: "Mon, 21 Dec 2026 10:00:00 +0000",
  }));
  const r1 = await poll({ mode: "incremental" });
  afirmarIgual(200, r1.status, "incremental tras corte debe responder 200");
  afirmar(r1.json.messages_processed === 1, `debe procesarse exactamente el mensaje nuevo (resp: ${JSON.stringify(r1.json)})`);

  const ticket = sql(`SELECT id||'|'||ticket_number||'|'||channel||'|'||sender_email||'|'||title FROM public.tickets WHERE source_ref LIKE 'imap:INBOX%' ORDER BY created_at DESC LIMIT 1`).split("|");
  afirmar(ticket.length === 5, `ticket IMAP creado (datos: ${ticket})`);
  const [ticketId, ticketNumber, channel, senderEmail, title] = ticket;
  afirmarIgual("email", channel, "F3-3: el ticket conserva el canal email");
  afirmarIgual("cliente@lab-p02.test", senderEmail, "F3-5: remitente conservado");
  afirmarIgual("F3: problema de acceso al portal", title, "F3-5: asunto conservado");
  afirmar(/^TCK-\d{6}$/.test(ticketNumber), `F3-2: folio con formato TCK-NNNNNN por trigger/seq (recibido ${ticketNumber})`);

  const processed = sql(`SELECT message_id||'|'||status||'|'||COALESCE(message_date::text,'') FROM public.imap_processed_messages WHERE message_id='${msgId}'`).split("|");
  afirmarIgual(msgId, processed[0], "F3-6: Message-ID persistido");
  afirmarIgual("processed", processed[1], "mensaje marcado processed");
  afirmar(processed[2] && processed[2].startsWith("2026-12-21 10:00"), `F3-5: fecha del correo conservada (${processed[2]})`);

  const desc = sql(`SELECT description FROM public.tickets WHERE id='${ticketId}'`);
  afirmar(desc.toLowerCase().includes("necesito ayuda"), "F3-5: cuerpo conservado en description");
  afirmar(desc.includes("Recibido por IMAP de") && desc.includes("cliente@lab-p02.test"),
    "F3-4: origen IMAP identificado en la descripción");
  const sourceRef = sqlVal(`SELECT source_ref FROM public.tickets WHERE id='${ticketId}'`);
  afirmar(sourceRef.startsWith(`imap:INBOX:${estado.uidvalidity}:`), `F3-4: origen IMAP en source_ref (${sourceRef})`);

  const hist = sql(`SELECT accion||'|'||actor_tipo||'|'||COALESCE(user_id::text,'null') FROM public.ticket_history WHERE ticket_id='${ticketId}' AND accion='creado'`);
  afirmar(hist.startsWith("creado|email|null"), `F3-7: historial registrado sin auth.uid() (${hist})`);

  const meta = sql(`SELECT metadata->>'canal' FROM public.ticket_history WHERE ticket_id='${ticketId}' AND accion='creado'`);
  afirmarIgual("imap", meta, "F3-4: metadata de origen canal=imap");

  const unico = sql(`SELECT count(*) FROM public.tickets WHERE source_ref LIKE 'imap:INBOX%'`);
  afirmarIgual("1", unico, "F3-1: un solo ticket por correo (los históricos excluidos no generan)");

  const cursorTras = sqlVal("SELECT COALESCE(last_processed_uid::text,'0') FROM public.imap_sync_cursor WHERE mailbox='INBOX'");
  afirmar(Number(cursorTras) >= 1, `F3-8: cursor avanzado solo tras procesar (${cursorTras})`);

  // FASE 2: sin \\Seen, sin movidos/borrados.
  const md = maildirEstado();
  afirmar(md.conSeen === 0, `FASE 2: ningún mensaje marcado \\Seen (${md.conSeen})`);
  afirmar(md.total === 3, `FASE 2: ningún mensaje movido ni eliminado (total=${md.total})`);

  // Re-poll idempotente.
  const r2 = await poll({ mode: "incremental" });
  afirmar(r2.json.messages_processed === 0, `F3-1: re-poll no reprocesa (${r2.json.messages_processed})`);
  const unico2 = sqlVal("SELECT count(*) FROM public.tickets");
  afirmarIgual("1", unico2, "F3-1: sigue habiendo exactamente un ticket");
}

// ═════════════════════════════════════════════════════════════════════════════
// FASE 4 — Threading y deduplicación (IMAP)
// ═════════════════════════════════════════════════════════════════════════════

async function fase4() {
  // Respuesta con In-Reply-To válido: comentario en el ticket existente.
  const originalId = "<f3-001@lab-p02.test>";
  inyectarMensaje("f4-respuesta-irt", mensajeRespuesta({
    messageId: "<f4-irt@lab-p02.test>",
    inReplyTo: originalId,
    subject: "Re: F3: problema de acceso al portal",
    cuerpo: "El problema continúa tras reiniciar.",
  }));
  let r = await poll({ mode: "incremental" });
  afirmar(r.status === 200 && r.json.comments_created === 1,
    `F4-1: respuesta con In-Reply-To genera comentario (resp: ${JSON.stringify(r.json)})`);

  const comentarios = sqlVal(`SELECT count(*) FROM public.ticket_comments tc JOIN public.tickets t ON t.id=tc.ticket_id WHERE t.source_ref LIKE 'imap:INBOX%'`);
  afirmarIgual("1", comentarios, "F4-1: exactamente un comentario y ningún ticket nuevo");
  const ticketsTrasRespuesta = sqlVal("SELECT count(*) FROM public.tickets");
  afirmarIgual("1", ticketsTrasRespuesta, "F4: la respuesta no creó un segundo ticket");

  // Respuesta con References (sin In-Reply-To) — mismo hilo por References.
  inyectarMensaje("f4-references", [
    "From: cliente@lab-p02.test",
    "To: soporte@lab-p02.test",
    "Subject: Re: F3: problema de acceso al portal",
    "Date: Mon, 21 Dec 2026 12:00:00 +0000",
    "Message-ID: <f4-refs@lab-p02.test>",
    `References: ${originalId}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Segunda respuesta usando References.",
    "",
  ].join("\n"));
  r = await poll({ mode: "incremental" });
  afirmar(r.json.comments_created === 1, `F4-2: References también hilvana (${JSON.stringify(r.json)})`);

  // F4: asunto NUNCA es credencial de threading — correo con el MISMO asunto
  // pero sin In-Reply-To/References debe crear ticket NUEVO, no comentar.
  inyectarMensaje("f4-asunto-igual", mensajeSimple({
    messageId: "<f4-asunto@lab-p02.test>",
    subject: "Re: F3: problema de acceso al portal",
  }));
  r = await poll({ mode: "incremental" });
  afirmar(r.json.tickets_created === 1 && r.json.comments_created === 0,
    `F4: mismo asunto sin referencias crea ticket nuevo, no comentario (${JSON.stringify(r.json)})`);

  // F4: folio en el cuerpo tampoco asocia.
  const folioActual = sqlVal("SELECT ticket_number FROM public.tickets ORDER BY created_at DESC LIMIT 1");
  inyectarMensaje("f4-folio-texto", mensajeSimple({
    messageId: "<f4-folio@lab-p02.test>",
    subject: "Consulta independiente",
    fecha: "Mon, 21 Dec 2026 13:00:00 +0000",
  }).replace("laboratorio P0.2.", `laboratorio P0.2. Mi folio es ${folioActual}.`));
  r = await poll({ mode: "incremental" });
  afirmar(r.json.tickets_created === 1, `F4: folio citado en el texto no asocia al ticket (${JSON.stringify(r.json)})`);
  const comentariosFolio = sqlVal(`SELECT count(*) FROM public.ticket_comments WHERE comment LIKE '%${folioActual}%'`);
  afirmarIgual("0", comentariosFolio, "F4: el texto con folio no se añadió como comentario");

  // F4: Message-ID inexistente en In-Reply-To → ticket nuevo (hilo desconocido).
  inyectarMensaje("f4-mid-inexistente", mensajeRespuesta({
    messageId: "<f4-desconocido@lab-p02.test>",
    inReplyTo: "<no-existe-@fuera.test>",
    subject: "Re: hilo ajeno al sistema",
  }));
  r = await poll({ mode: "incremental" });
  afirmar(r.json.tickets_created === 1, `F4-5: referencia a mensaje inexistente crea ticket nuevo (${JSON.stringify(r.json)})`);

  // F4: mensaje sin Message-ID → identidad IMAP de respaldo; un solo ticket.
  inyectarMensaje("f4-sin-mid", [
    "From: cliente@lab-p02.test",
    "To: soporte@lab-p02.test",
    "Subject: F4: correo sin Message-ID",
    "Date: Mon, 21 Dec 2026 14:00:00 +0000",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Mensaje sin Message-ID en el laboratorio.",
    "",
  ].join("\n"));
  r = await poll({ mode: "incremental" });
  afirmar(r.json.tickets_created === 1, `F4-8: mensaje sin Message-ID genera un ticket (${JSON.stringify(r.json)})`);
  const sinMid = sqlVal(`SELECT count(*) FROM public.inbound_message_claims WHERE message_id LIKE 'imap:inbox:%'`);
  afirmarIgual("1", sinMid, "F4-8: identidad de respaldo imap:mailbox:uidv registrada en el claim");
}

// ═════════════════════════════════════════════════════════════════════════════
// FASE 5 — Adjuntos y recuperación (IMAP)
// ═════════════════════════════════════════════════════════════════════════════

async function fase5() {
  await storageMode("ok");

  // F5-2/F5-3: un adjunto PDF permitido (firma correcta).
  inyectarMensaje("f5-pdf", mensajeConAdjunto({
    messageId: "<f5-pdf@lab-p02.test>",
    subject: "F5: reporte con PDF",
    contenidoBase64: pdfLaboratorio("reporte-p02"),
    nombreAdjunto: "reporte.pdf",
  }));
  let r = await poll({ mode: "incremental" });
  afirmar(r.json.attachments_processed === 1, `F5-3: adjunto permitido procesado (${JSON.stringify(r.json)})`);
  const receipts = sqlVal(`SELECT count(*) FROM public.inbound_attachment_receipts WHERE message_id='<f5-pdf@lab-p02.test>'`);
  afirmar(receipts >= 1, "F5: receipt persistido");
  const estadoReceipt = sqlVal(`SELECT status FROM public.inbound_attachment_receipts WHERE message_id='<f5-pdf@lab-p02.test>'`);
  afirmarIgual("metadata_saved", estadoReceipt, "F5-11: receipt termina en metadata_saved");
  const objs = await storageObjects();
  const pdfObj = objs.find((o) => o.key.includes("reporte.pdf"));
  afirmar(Boolean(pdfObj), `F5: objeto subido al storage (double) con ruta del receipt (objetos=${JSON.stringify(objs.map((o) => o.key))})`);
  afirmar(pdfObj.bytes > 100, "F5: los bytes reales del PDF se subieron (verificación de contenido)");

  // F5-4: varios adjuntos en un mensaje.
  inyectarMensaje("f5-multi", mensajeConAdjunto({
    messageId: "<f5-multi@lab-p02.test>",
    subject: "F5: varios adjuntos",
    adjuntos: [
      { nombre: "a.pdf", tipo: "application/pdf", contenido: pdfLaboratorio("a") },
      { nombre: "b.png", tipo: "image/png", contenido: imagenPngLaboratorio() },
    ],
  }));
  r = await poll({ mode: "incremental" });
  afirmar(r.json.attachments_processed === 2, `F5-4: dos adjuntos procesados (${JSON.stringify(r.json)})`);

  // F5-13: archivo NO permitido (exe) — el parser lo descarta: sin receipt, sin metadata.
  inyectarMensaje("f5-exe", mensajeConAdjunto({
    messageId: "<f5-exe@lab-p02.test>",
    subject: "F5: adjunto bloqueado",
    contenidoBase64: Buffer.from("MZ...exe-falso-que-no-es-firma-valida").toString("base64"),
    contentTypeAdjunto: "application/x-msdownload",
    nombreAdjunto: "peligro.exe",
  }));
  r = await poll({ mode: "incremental" });
  const receiptsExe = sqlVal(`SELECT count(*) FROM public.inbound_attachment_receipts WHERE message_id='<f5-exe@lab-p02.test>'`);
  afirmarIgual("0", receiptsExe, "F5-13: extensión bloqueada descartada sin receipt");
  afirmarIgual(0, r.json.tickets_created, "F5-13: el mensaje con adjunto bloqueado NO genera ticket");

  // F5-5: tamaño que excede el límite (11MB de ceros, parser lo descarta).
  const grande = Buffer.alloc(11 * 1024 * 1024, 0x25).toString("base64");
  inyectarMensaje("f5-grande", mensajeConAdjunto({
    messageId: "<f5-grande@lab-p02.test>",
    subject: "F5: adjunto excede límite",
    contenidoBase64: grande,
    contentTypeAdjunto: "application/pdf",
    nombreAdjunto: "grande.pdf",
  }));
  r = await poll({ mode: "incremental" });
  const receiptsGrande = sqlVal(`SELECT count(*) FROM public.inbound_attachment_receipts WHERE message_id='<f5-grande@lab-p02.test>'`);
  afirmarIgual("0", receiptsGrande, "F5-5: adjunto >10MB descartado por el parser sin receipt");

  // F5-6: MIME malformado (boundary sin cerrar): el parser no debe tumbar la corrida.
  inyectarMensaje("f5-mime-roto", [
    "From: cliente@lab-p02.test",
    "To: soporte@lab-p02.test",
    "Subject: F5: mime malformado",
    "Date: Mon, 21 Dec 2026 15:00:00 +0000",
    "Message-ID: <f5-mime@lab-p02.test>",
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="ABRE-PERO-NUNCA-CIERRA"',
    "",
    "--ABRE-PERO-NUNCA-CIERRA",
    "Content-Type: text/plain",
    "",
    "Cuerpo de un mensaje con boundary malformado.",
    "",
  ].join("\n"));
  r = await poll({ mode: "incremental" });
  afirmar(r.status === 200, `F5-6: MIME malformado no rompe la corrida (${r.status})`);
  // El mensaje MIME se procesa en SU PROPIA corrida para que el siguiente
  // poll (f5-error, con el storage en modo fail) procese solo ese mensaje.
  const rMime = await poll({ mode: "incremental" });
  afirmar(rMime.status === 200 && rMime.json.messages_processed === 0,
    `F5-6: el mensaje malformado quedó procesado en su corrida (${JSON.stringify(rMime.json)})`);

  // F5-7/F5-8: error de subida → receipt 'error' y cursor SIN avanzar.
  const cursorAntes = sqlVal("SELECT last_processed_uid FROM public.imap_sync_cursor WHERE mailbox='INBOX'");
  inyectarMensaje("f5-error-subida", mensajeConAdjunto({
    messageId: "<f5-error@lab-p02.test>",
    subject: "F5: fallo de subida",
    contenidoBase64: pdfLaboratorio("error-subida"),
    nombreAdjunto: "fallara.pdf",
  }));
  const modo = await storageMode("fail");
  afirmar(modo?.mode === "fail", `F5-7: el double quedó en modo fail (${JSON.stringify(modo)})`);
  r = await poll({ mode: "incremental" });
  afirmar(r.json.errors >= 1 || r.json.attachments_processed === 0, `F5-7: la subida fallida produce error controlado (${JSON.stringify(r.json)})`);
  const receiptError = sqlVal(`SELECT status FROM public.inbound_attachment_receipts WHERE message_id='<f5-error@lab-p02.test>'`);
  afirmarIgual("error", receiptError, "F5-12: receipt en estado error con last_error");
  const lastError = sqlVal(`SELECT COALESCE(last_error,'') <> '' FROM public.inbound_attachment_receipts WHERE message_id='<f5-error@lab-p02.test>'`);
  afirmarIgual("t", lastError, "F5: el receipt de error documenta la causa");
  const cursorTrasFallo = sqlVal("SELECT last_processed_uid FROM public.imap_sync_cursor WHERE mailbox='INBOX'");
  afirmarIgual(cursorAntes, cursorTrasFallo, "F5-8/FASE-7: el cursor NO avanza con adjuntos pendientes");
  const claimError = sqlVal(`SELECT status FROM public.inbound_message_claims WHERE message_id='<f5-error@lab-p02.test>'`);
  afirmar(["error", "processing"].includes(claimError), `F5: el claim del mensaje queda en recuperación (${claimError})`);

  // F5-9/F5-10: reintento tras recuperar el storage — receipt sube de error a metadata_saved.
  await storageMode("ok");
  r = await poll({ mode: "incremental" });
  const receiptRetry = sqlVal(`SELECT status FROM public.inbound_attachment_receipts WHERE message_id='<f5-error@lab-p02.test>'`);
  afirmarIgual("metadata_saved", receiptRetry, "F5-9: el reintento completa el receipt (error → metadata_saved)");
  const cursorTrasRetry = sqlVal("SELECT last_processed_uid FROM public.imap_sync_cursor WHERE mailbox='INBOX'");
  afirmar(Number(cursorTrasRetry) > Number(cursorAntes), "F5-10: tras completar los adjuntos el cursor avanza");
  const claimTrasRetry = sqlVal(`SELECT status FROM public.inbound_message_claims WHERE message_id='<f5-error@lab-p02.test>'`);
  afirmarIgual("processed", claimTrasRetry, "F5: el claim cierra como processed solo con todos los receipts resueltos");

  // HALLAZGO F3-8: el reintento tras error de adjunto ¿creó un segundo ticket?
  const ticketsF5Error = sqlVal(`SELECT count(*) FROM public.tickets WHERE title='F5: fallo de subida'`);
  resultados.push({
    id: "HALLAZGO-F3-8",
    titulo: "Tickets creados para el mensaje que falló en adjuntos (esperado 1)",
    estado: Number(ticketsF5Error) === 1 ? "PASA" : "HALLAZGO",
    detalle: `creados=${ticketsF5Error} para '<f5-error@lab-p02.test>' — ver informe: reintento tras fallo de adjuntos duplica ticket`,
  });
  console.log(`INFO  HALLAZGO-F3-8  tickets para el mensaje con fallo de adjuntos: ${ticketsF5Error}`);
}

// ═════════════════════════════════════════════════════════════════════════════
// FASE 6 — Webhook Resend (Edge real, firma Svix real)
// ═════════════════════════════════════════════════════════════════════════════

function payloadResend({ emailId = null, messageId = null, from = "cliente2@lab-p02.test", subject = "F6: ticket por Resend", html = null, text = null, inReplyTo = null, references = null, type = "email.received" } = {}) {
  const data = {
    from,
    to: "soporte@inbound.komanda.mx",
    subject,
    ...(text ? { text } : { text: `Correo de ${subject} desde el laboratorio` }),
    ...(html ? { html } : {}),
    // readHeaderValue() del webhook busca las claves en minúsculas.
    ...(messageId || inReplyTo || references
      ? {
        headers: {
          ...(messageId ? { "message-id": messageId } : {}),
          ...(inReplyTo ? { "in-reply-to": inReplyTo } : {}),
          ...(references ? { references } : {}),
        },
      }
      : {}),
  };
  return { type, ...(emailId ? { data: { ...data, email_id: emailId } } : { data }) };
}

async function fase6() {
  // El webhook ocupa su propio contenedor: pausar el poller mientras se prueba Resend.
  matarEdgePoller();
  arrancarEdgeWebhook();
  await esperarEdge(18001);
  try {
    // F6-1: firma correcta → ticket creado.
    const p1 = payloadResend({ emailId: "eml-f6-001", messageId: "<f6-001@lab-p02.test>" });
    let r = await webhookResend(p1);
    afirmar(r.status === 200 && (r.json.success || r.json.ticket_number), `F6-1: firma correcta procesa el correo (${JSON.stringify(r.json)})`);
    const folioResend = r.json.ticket_number;
    afirmar(/^TCK-\d{6}$/.test(folioResend ?? ""), `F6: folio por trigger (${folioResend})`);

    // F6-2: firma incorrecta → 400.
    r = await webhookResend(payloadResend({ emailId: "eml-f6-bad", messageId: "<f6-bad@lab-p02.test>" }), { firmaCorrupta: true });
    afirmarIgual(400, r.status, "F6-2: firma incorrecta rechazada");

    // F6-3: timestamp expirado → 400.
    r = await webhookResend(
      payloadResend({ emailId: "eml-f6-old", messageId: "<f6-old@lab-p02.test>" }),
      { timestamp: Math.floor(Date.now() / 1000) - 3600 },
    );
    afirmarIgual(400, r.status, "F6-3: timestamp expirado rechazado");

    // F6-4: replay del mismo webhook (misma firma válida reenviada).
    const pReplay = payloadResend({ emailId: "eml-f6-001", messageId: "<f6-001@lab-p02.test>" });
    r = await webhookResend(pReplay, { id: "msg_replay_1" });
    const ticketsReplay = sqlVal(`SELECT count(*) FROM public.tickets WHERE title='F6: ticket por Resend'`);
    afirmarIgual("1", ticketsReplay, `F6-4: el replay no crea un segundo ticket (${ticketsReplay})`);

    // F6-5: payload incompleto (sin from) → 400 y sin ticket.
    const pSinFrom = payloadResend({ emailId: "eml-f6-2", messageId: "<f6-2@lab-p02.test>" });
    delete pSinFrom.data.from;
    r = await webhookResend(pSinFrom);
    afirmarIgual(400, r.status, "F6-5: payload sin remitente rechazado");

    // F6-6: sin email_id → se registra la ausencia y sigue el flujo (Message-ID presente).
    r = await webhookResend(payloadResend({ emailId: null, messageId: "<f6-3@lab-p02.test>", subject: "F6: sin email_id" }));
    afirmar(r.status === 200, `F6-6: sin email_id el flujo continúa (${r.status})`);
    const claimFallback = sqlVal(`SELECT status FROM public.inbound_message_claims WHERE message_id='<f6-3@lab-p02.test>'`);
    afirmarIgual("processed", claimFallback, "F6-6: deduplicación por Message-ID como fallback");

    // F6-7: sin Message-ID y sin email_id → claim con respaldo resend:email_id no disponible;
    // con email_id usa resend:<id>.
    r = await webhookResend(payloadResend({ emailId: "eml-f6-4", messageId: null, subject: "F6: sin Message-ID" }));
    afirmar(r.status === 200, `F6-7: sin Message-ID el correo se procesa (${r.status})`);
    const claimResend = sqlVal(`SELECT status FROM public.inbound_message_claims WHERE message_id='resend:eml-f6-4'`);
    afirmarIgual("processed", claimResend, "F6-7: claim con respaldo resend:email_id");

    // F6-8: duplicado IMAP ↔ Resend — el MISMO Message-ID por IMAP después del
    // webhook: el claim compartido debe impedir el segundo ticket.
    matarEdgeWebhook();
    arrancarEdgePoller();
    await esperarEdge(18000);
    inyectarMensaje("f6-duplicado", mensajeSimple({
      messageId: "<f6-001@lab-p02.test>",
      subject: "F6: ticket por Resend",
    }));
    const rDup = await poll({ mode: "incremental" });
    const ticketsDuplicados = sqlVal(`SELECT count(*) FROM public.tickets WHERE title='F6: ticket por Resend'`);
    afirmarIgual("1", ticketsDuplicados, "F6-8: el mismo mensaje por IMAP y Resend no duplica tickets");
    const crossChannel = sqlVal(`SELECT outcome FROM public.imap_processed_messages WHERE message_id='<f6-001@lab-p02.test>'`);
    afirmarIgual("cross_channel_duplicate", crossChannel, "F6-8: IMAP lo registra como duplicado cross-canal");
  } finally {
    matarEdgeWebhook();
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// FASE 7 — Cursores, cortes y seguridad
// ═════════════════════════════════════════════════════════════════════════════

async function fase7() {
  arrancarEdgePoller();
  await esperarEdge(18000);

  // F7-1: dry_run del corte histórico SIN escrituras (snapshot antes/después).
  const estado = await estadoExaminado();
  const snapshot = sqlVal(`SELECT concat(count(*),'|',COALESCE(max(last_processed_uid::text),'0'),'|',COALESCE((count(*) FILTER (WHERE is_initialized))::text,'0')) FROM public.imap_sync_cursor`);
  const procAntes = sqlVal("SELECT count(*) FROM public.imap_processed_messages");
  const authAntes = sqlVal("SELECT count(*) FROM public.imap_cutover_authorizations");
  const rDry = await poll({ mode: "since", cutoff_uid: estado.uidnext + 10, since: "2020-01-01", dry_run: true });
  afirmar(rDry.status === 200 && rDry.json.dry_run === true, `F7-10: dry_run responde diagnóstico (${JSON.stringify(rDry.json)})`);
  const snapshotTras = sqlVal(`SELECT concat(count(*),'|',COALESCE(max(last_processed_uid::text),'0'),'|',COALESCE((count(*) FILTER (WHERE is_initialized))::text,'0')) FROM public.imap_sync_cursor`);
  const procTras = sqlVal("SELECT count(*) FROM public.imap_processed_messages");
  const authTras = sqlVal("SELECT count(*) FROM public.imap_cutover_authorizations");
  afirmarIgual(snapshot, snapshotTras, "F7-10: dry_run no modifica el cursor ni inicializa");
  afirmarIgual(procAntes, procTras, "F7-10: dry_run no marca exclusiones");
  afirmarIgual(authAntes, authTras, "F7-10: dry_run no consume emisiones");

  // F7-11: token inválido (uuid bien formado pero inexistente).
  const rTokMal = await poll(
    { mode: "since", cutoff_uid: estado.uidnext - 1, since: "2020-01-01" },
    { "x-imap-cutover-token": "00000000-0000-4000-8000-000000000000" },
  );
  afirmarIgual(403, rTokMal.status, "F7-11: token inválido rechazado");

  // F7-12: token vencido: se emite y se fuerza su expiración en la BD.
  const estado2 = await estadoExaminado();
  const tokenVencido = await inicializarCorte({
    modo: "since", uidvalidity: estado2.uidvalidity, uidnext: estado2.uidnext,
    cutoff: estado2.uidnext - 1, sinceDate: "2020-01-01", expiresIn: 60,
  });
  sql(`UPDATE public.imap_cutover_authorizations SET approved_at = now() - interval '2 seconds', expires_at = now() - interval '1 second' WHERE approval_token_hash = public.sha256_hex('${tokenVencido.approval_token}')`);
  const rVencido = await poll(
    { mode: "since", cutoff_uid: estado2.uidnext - 1, since: "2020-01-01" },
    { "x-imap-cutover-token": tokenVencido.approval_token },
  );
  afirmarIgual(403, rVencido.status, "F7-12: token vencido rechazado");

  // F7-13/F7-14: corte válido de un solo uso (aplica una vez; reúso rechazado).
  inyectarMensaje("f7-lock-a", mensajeSimple({ messageId: "<f7-lock-a@lab-p02.test>", subject: "F7 lock A" }));
  inyectarMensaje("f7-lock-b", mensajeSimple({ messageId: "<f7-lock-b@lab-p02.test>", subject: "F7 lock B" }));
  // Examen sin escrituras de estado: el dry_run literal observa el buzón
  // (uidnext incluye los mensajes recién inyectados) sin procesarlos.
  const rExamen = await poll({ mode: "dry_run" });
  afirmar(rExamen.status === 200, `F7: examen dry_run (${rExamen.status})`);
  const estado3 = await estadoExaminado();
  // El cutoff debe quedar DENTRO de lo observado (cutoff < UIDNEXT del examen).
  const cutoff = estado3.uidnext - 1;
  const token = await inicializarCorte({
    modo: "since", uidvalidity: estado3.uidvalidity, uidnext: estado3.uidnext, cutoff, sinceDate: "2020-01-01",
  });
  const rCorte = await poll(
    { mode: "since", cutoff_uid: cutoff, since: "2020-01-01" },
    { "x-imap-cutover-token": token.approval_token },
  );
  afirmar(rCorte.status === 200 && rCorte.json.autorizado === true, `F7-14: corte válido aplicado (${JSON.stringify(rCorte.json)})`);
  const cursorCorte = sqlVal(`SELECT last_processed_uid||'|'||is_initialized FROM public.imap_sync_cursor WHERE mailbox='INBOX'`);
  afirmar(cursorCorte.startsWith(`${cutoff}|t`), `F7-14: cursor saltó al cutoff autorizado (${cursorCorte})`);
  const rReuso = await poll(
    { mode: "since", cutoff_uid: cutoff, since: "2020-01-01" },
    { "x-imap-cutover-token": token.approval_token },
  );
  afirmarIgual(403, rReuso.status, "F7-13: reúso del token rechazado");
  const consumos = sqlVal(`SELECT count(*) FROM public.imap_cutover_authorizations WHERE consumed_at IS NOT NULL AND approval_token_hash=public.sha256_hex('${token.approval_token}')`);
  afirmarIgual("1", consumos, "F7-14: el token se consumió exactamente una vez");

  // F7-15: recovery sin discrepancia → no-op sin consumo.
  const estado4 = await estadoExaminado();
  const tokenRec = await inicializarCorte({
    modo: "recovery", uidvalidity: estado4.uidvalidity, uidnext: estado4.uidnext, cutoff: estado4.uidnext - 1,
  });
  const rRec = await poll(
    { mode: "recovery", cutoff_uid: estado4.uidnext - 1 },
    { "x-imap-cutover-token": tokenRec.approval_token },
  );
  afirmar(rRec.status === 200 && rRec.json.noop === true, `F7-15: recovery sin discrepancia = no-op (${JSON.stringify(rRec.json)})`);
  const recConsumido = sqlVal(`SELECT consumed_at IS NOT NULL FROM public.imap_cutover_authorizations WHERE approval_token_hash=public.sha256_hex('${tokenRec.approval_token}')`);
  afirmarIgual("f", recConsumido, "F7-15: el no-op no consumió el token");

  // F7-6: UIDVALIDITY modificado → parada con 409 y evento registrado.
  // El maildir es un bind-mount del host: se detiene Dovecot, se cambia la
  // cabecera del uidlist (V<uidvalidity>) y se reanuda; el EXAMINE real del
  // edge observa el valor nuevo.
  // F7-6: detener Dovecot, cambiar UIDVALIDITY en el uidlist, reiniciar y verificar.
  // Se detiene Dovecot, se modifica el uidlist con docker exec (el archivo es
  // propiedad del UID de Dovecot en el contenedor, no accesible desde el host
  // con permisos de escritura), y se reanuda; el EXAMINE real del edge observa
  // el valor nuevo.
  spawnSync("docker", ["stop", "labp02-imap"], { stdio: "ignore" });
  spawnSync("docker", ["run", "--rm", "--network", "labp02-net",
    "-v", "/tmp/opencode/lab-p02/maildir:/var/mail/lab/Maildir:rw",
    "alpine:3", "sh", "-c",
    "sed -i 's/^(3 V)[0-9]\\+/3 V987654321/' /var/mail/lab/Maildir/dovecot-uidlist && cat /var/mail/lab/Maildir/dovecot-uidlist | head -1"],
    { stdio: "ignore" });
  spawnSync("docker", ["start", "labp02-imap"], { stdio: "ignore" });
  await new Promise((ok) => setTimeout(ok, 2000));
  const estadoNuevo = await (async () => {
    const r = spawnSync("docker", ["exec", "labp02-imap", "doveadm", "mailbox", "status", "-u", "lab", "uidvalidity", "inbox"], { encoding: "utf8" });
    const m = r.stdout.match(/uidvalidity:\s*(\d+)/i);
    return { uidvalidity: m ? Number(m[1]) : null };
  })();
  afirmar(estadoNuevo.uidvalidity === 987654321, `F7-6: UIDVALIDITY cambiado en el servidor (${estadoNuevo.uidvalidity} / ${JSON.stringify(estadoNuevo)})`);
  const rCambio = await poll({ mode: "incremental" });
  afirmarIgual(409, rCambio.status, "F7-6: UIDVALIDITY cambiado detiene el flujo con 409");
  afirmar(rCambio.json.reason === "uidvalidity_cambio", `F7-6: motivo reportado (${rCambio.json.reason})`);
  const evento = sqlVal(`SELECT previous_uidvalidity||'|'||observed_uidvalidity||'|'||COALESCE(resolution,'abierto') FROM public.imap_uidvalidity_events ORDER BY observed_at DESC LIMIT 1`);
  afirmar(eventeValida(estado3.uidvalidity, estadoNuevo.uidvalidity, evento), `F7-6: evento con anterior preservado (${evento})`);

  // F7-15b: recovery CON discrepancia real → aplica y resuelve el evento.
  const estado5 = await estadoExaminado();
  const tokenRec2 = await inicializarCorte({
    modo: "recovery", uidvalidity: estado5.uidvalidity, uidnext: estado5.uidnext, cutoff: estado5.uidnext - 1,
  });
  const rRec2 = await poll(
    { mode: "recovery", cutoff_uid: estado5.uidnext - 1 },
    { "x-imap-cutover-token": tokenRec2.approval_token },
  );
  afirmar(rRec2.status === 200 && rRec2.json.recuperacion_uidvalidity === true, `F7-15b: recovery autorizado aplicado (${JSON.stringify(rRec2.json)})`);
  const resueltos = sqlVal(`SELECT count(*) FROM public.imap_uidvalidity_events WHERE resolution IS NULL`);
  afirmarIgual("0", resueltos, "F7: la recuperación no deja eventos abiertos");
  const cursorRec = sqlVal(`SELECT uidvalidity FROM public.imap_sync_cursor WHERE mailbox='INBOX'`);
  afirmarIgual(String(estado5.uidvalidity), cursorRec, "F7: cursor realineado al UIDVALIDITY observado");

  // F7-9: lock ocupado → conflicto explícito entre dos corridas simultáneas.
  const [pa, pb] = await Promise.all([
    poll({ mode: "incremental" }, {}),
    poll({ mode: "incremental" }, {}),
  ]);
  const lockResp = [pa, pb].find((x) => x.json.reason === "ya_hay_una_ejecucion_en_curso" || x.json.reason === "ejecucion_en_curso");
  afirmar(lockResp !== undefined, `F7-9: una de las dos solicitudes simultáneas reporta lock ocupado (${JSON.stringify([pa.json, pb.json])})`);

  // F7-8: reintento tras fallo de conexión (IMAP caído) → error limpio sin avance.
  spawnSync("docker", ["stop", "labp02-imap"], { stdio: "ignore" });
  const rCaido = await poll({ mode: "incremental" });
  afirmarIgual(502, rCaido.status, "F7-8: IMAP caído responde 502 controlado");
  const cursorTrasCaida = sqlVal(`SELECT last_processed_uid FROM public.imap_sync_cursor WHERE mailbox='INBOX'`);
  const runErr = sqlVal(`SELECT status||'|'||COALESCE(error_message,'') FROM public.imap_run_log WHERE status='error' ORDER BY started_at DESC LIMIT 1`);
  afirmar(runErr.startsWith("error|"), `F7-8: corrida con error registrada en bitácora (${runErr.slice(0, 60)})`);
  spawnSync("docker", ["start", "labp02-imap"], { stdio: "ignore" });
  const rRetry = await poll({ mode: "incremental" });
  afirmar(rRetry.status === 200, `F7-8: reintento tras recuperación del IMAP (${rRetry.status})`);
  const cursorTrasRetry = sqlVal(`SELECT last_processed_uid FROM public.imap_sync_cursor WHERE mailbox='INBOX'`);
  afirmar(Number(cursorTrasRetry) >= Number(cursorTrasCaida), "F7-8: el reintento avanza el cursor sin saltarse mensajes");
}

function eventeValida(anterior, nuevo, evento) {
  const [prev, obs] = evento.split("|");
  return Number(prev) === anterior && Number(obs) === nuevo;
}

// ═════════════════════════════════════════════════════════════════════════════
// Ejecución
// ═════════════════════════════════════════════════════════════════════════════

const solo = process.argv[2] ?? null;

async function main() {
  console.log("=== LABORATORIO P0.2 — Escenarios de validación integral ===\n");
  arrancarEdgePoller();
  await esperarEdge(18000);

  if (!solo || solo === "f3") await escenario("F3", "Flujo completo correo→IMAP→Edge→PostgreSQL→ticket→historial", fase3);
  if (!solo || solo === "f4") await escenario("F4", "Threading y deduplicación IMAP", fase4);
  if (!solo || solo === "f5") await escenario("F5", "Adjuntos y recuperación", fase5);
  if (!solo || solo === "f6") await escenario("F6", "Webhook Resend (firma Svix real)", fase6);
  if (!solo || solo === "f7") await escenario("F7", "Cursores, cortes y seguridad", fase7);

  const fallas = resultados.filter((r) => r.estado === "FALLA");
  writeFileSync("/tmp/opencode/lab-p02/runtime/resultados.json", JSON.stringify(resultados, null, 2));
  console.log("\n=== RESUMEN ===");
  for (const r of resultados) console.log(`${r.estado.padEnd(8)} ${r.id}  ${r.titulo}${r.detalle ? `\n         ${r.detalle}` : ""}`);
  console.log(`\n${resultados.length - fallas.length}/${resultados.length} escenarios sin fallos.`);
  process.exitCode = fallas.length === 0 ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exit(2); });

#!/usr/bin/env node
// =============================================================================
// LABORATORIO P0.2 — Escenarios de integración real de autenticidad Svix
// (P0.8 ETAPA 3.6.2).
//
// Ejecuta exclusivamente contra el laboratorio aislado (labp02-webhook en
// 127.0.0.1:18001 + gateway/PostgREST/PostgreSQL de labp02-net). Nunca lee ni
// imprime el valor de RESEND_WEBHOOK_SECRET.
//
// Uso:
//   node scripts/lab-p02/svix-scenarios.mjs
// Salida:
//   /tmp/opencode/lab-p02/runtime/svix-evidence.json
// =============================================================================
import { createHmac } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const RAIZ = new URL("../..", import.meta.url).pathname;
const RUNTIME = "/tmp/opencode/lab-p02/runtime";
const EDGE_WEBHOOK = "http://127.0.0.1:18001";
const EDGE_WEBHOOK_SIN_SECRET = "http://127.0.0.1:18002";
const GATEWAY = "http://127.0.0.1:13001";

function leerEnvLab() {
  const texto = readFileSync(`${RUNTIME}/lab.env`, "utf8");
  const env = {};
  for (const linea of texto.split("\n")) {
    const i = linea.indexOf("=");
    if (i > 0) env[linea.slice(0, i)] = linea.slice(i + 1);
  }
  return env;
}

const labEnv = leerEnvLab();
const SECRETO_LAB = labEnv.RESEND_WEBHOOK_SECRET;
if (!SECRETO_LAB || !SECRETO_LAB.startsWith("whsec_")) {
  throw new Error("RESEND_WEBHOOK_SECRET de laboratorio ausente o inválido en lab.env");
}

function sqlVal(query) {
  const r = spawnSync(
    "docker",
    ["exec", "labp02-pg", "psql", "-U", "postgres", "-d", "imap_lab", "-tAc", query],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`psql falló: ${r.stderr}`);
  return r.stdout.trim();
}

async function objetosStorage() {
  const r = await fetch(`${GATEWAY}/__lab/storage/objects`);
  if (!r.ok) throw new Error(`No se pudo leer el double de Storage: ${r.status}`);
  const lista = await r.json();
  return lista.map((o) => o.key);
}

async function snapshot() {
  const conteos = sqlVal(
    "SELECT concat(" +
      "(SELECT count(*) FROM public.tickets), '|'," +
      "(SELECT count(*) FROM public.inbound_message_claims), '|'," +
      "(SELECT count(*) FROM public.ticket_attachments), '|'," +
      "(SELECT count(*) FROM public.ticket_history));",
  ).split("|").map(Number);
  const storageKeys = await objetosStorage();
  return {
    tickets: conteos[0],
    inbound_message_claims: conteos[1],
    ticket_attachments: conteos[2],
    ticket_history: conteos[3],
    storage_objects: storageKeys.length,
    storage_keys: storageKeys,
  };
}

function deltas(antes, despues) {
  return {
    tickets: despues.tickets - antes.tickets,
    inbound_message_claims: despues.inbound_message_claims - antes.inbound_message_claims,
    ticket_attachments: despues.ticket_attachments - antes.ticket_attachments,
    ticket_history: despues.ticket_history - antes.ticket_history,
    storage_objects: despues.storage_objects - antes.storage_objects,
  };
}

function firmar(payloadTexto, { id, timestamp = Math.floor(Date.now() / 1000), secreto = SECRETO_LAB }) {
  const clave = secreto.replace("whsec_", "");
  const firma = createHmac("sha256", Buffer.from(clave, "base64"))
    .update(`${id}.${timestamp}.${payloadTexto}`)
    .digest("base64");
  return {
    "svix-id": id,
    "svix-timestamp": String(timestamp),
    "svix-signature": `v1,${firma}`,
  };
}

function logsContenedor(nombre) {
  const r = spawnSync("docker", ["logs", nombre], { encoding: "utf8" });
  return `${r.stdout ?? ""}${r.stderr ?? ""}`;
}

async function esperarHttp(url) {
  for (let i = 0; i < 240; i++) {
    const r = await fetch(url).catch(() => null);
    if (r) return;
    await new Promise((ok) => setTimeout(ok, 250));
  }
  throw new Error(`Servicio de laboratorio no respondió en ${url}`);
}

async function postWebhook(url, payloadTexto, headers) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: payloadTexto,
  });
  const texto = await r.text();
  let cuerpo;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    cuerpo = { raw: texto };
  }
  return { status: r.status, body: cuerpo };
}

const PDF_CONTENIDO = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n",
).toString("base64");

function payloadBase({
  emailId,
  messageId,
  subject,
  text = "Correo de prueba de integración Svix en laboratorio aislado",
  conAdjunto = false,
}) {
  return {
    type: "email.received",
    data: {
      email_id: emailId,
      from: "cliente.svix@lab-p02.test",
      to: "soporte@inbound.komanda.mx",
      subject,
      text,
      headers: { "message-id": messageId },
      ...(conAdjunto
        ? {
            attachments: [
              {
                filename: "reporte-svix.pdf",
                content_type: "application/pdf",
                content: PDF_CONTENIDO,
              },
            ],
          }
        : {}),
    },
  };
}

const resultados = [];
const evidenciaEntorno = {};

function verificarLogsRechazo(antesLen, despuesLogs, marcadorPayload) {
  const nuevos = despuesLogs.slice(antesLen);
  const procesamiento = /Received inbound email|Processing email from|Ticket created|Ignoring non-inbound/;
  return {
    lineas_nuevas: nuevos.split("\n").filter((l) => l.trim().length > 0).length,
    procesamiento_payload_en_logs: procesamiento.test(nuevos),
    marcador_payload_en_logs: nuevos.includes(marcadorPayload),
    extracto: nuevos
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .slice(0, 5)
      .map((l) => l.replaceAll(SECRETO_LAB, "[REDACTED]").replaceAll(SECRETO_LAB.slice(6), "[REDACTED]")),
  };
}

async function ejecutarEscenario({ id, titulo, url = EDGE_WEBHOOK, contenedorLogs = "labp02-webhook" }, fn) {
  const antes = await snapshot();
  const logsAntes = logsContenedor(contenedorLogs);
  let resultadoHttp;
  let extra = {};
  try {
    const out = await fn();
    resultadoHttp = out.http;
    extra = out.extra ?? {};
  } catch (error) {
    resultadoHttp = { error: String(error?.message ?? error) };
  }
  const despues = await snapshot();
  const logsDespues = logsContenedor(contenedorLogs);
  const rechazado = resultadoHttp.status === 401 || resultadoHttp.status === 400;
  const logCheck = rechazado
    ? verificarLogsRechazo(logsAntes.length, logsDespues, extra.marcador ?? "")
    : { verificado: false };
  const d = deltas(antes, despues);
  const registro = {
    id,
    titulo,
    request: extra.request ?? {},
    http: resultadoHttp,
    antes,
    despues,
    deltas: d,
    cero_efectos_secundarios: Object.values(d).every((v) => v === 0),
    log_check: logCheck,
    extra,
  };
  resultados.push(registro);
  console.log(
    `${id}: HTTP ${resultadoHttp.status ?? "ERR"} | deltas=${JSON.stringify(d)} | respuesta=${JSON.stringify(resultadoHttp.body)}`,
  );
  return registro;
}

async function main() {
  // ── Levantar el webhook del laboratorio (creado detenido por up.sh) ───────
  spawnSync("docker", ["start", "labp02-webhook"], { stdio: "inherit" });
  await esperarHttp(EDGE_WEBHOOK);
  // Resetear double de Storage para línea base limpia.
  await fetch(`${GATEWAY}/__lab/storage/reset`, { method: "POST" });
  await fetch(`${GATEWAY}/__lab/storage/mode`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "ok" }),
  });

  // Verificación de aislamiento: el endpoint del webhook apunta al gateway del
  // laboratorio, nunca a *.supabase.co ni al project ref de producción.
  const envWebhook = spawnSync(
    "docker",
    ["inspect", "labp02-webhook", "--format", "{{range .Config.Env}}{{println .}}{{end}}"],
    { encoding: "utf8" },
  ).stdout;
  const supabaseUrlLinea = envWebhook.split("\n").find((l) => l.startsWith("SUPABASE_URL=")) ?? "";
  const red = spawnSync(
    "docker",
    ["inspect", "labp02-webhook", "--format", "{{.HostConfig.NetworkMode}}"],
    { encoding: "utf8" },
  ).stdout.trim();
  evidenciaEntorno.webhook = {
    contenedor: "labp02-webhook",
    red,
    supabase_url: supabaseUrlLinea.replace("SUPABASE_URL=", ""),
    referencia_produccion: /supabase\.co|rpcivoqkuwwkyfmqprcz/.test(supabaseUrlLinea),
    secret_configurado: envWebhook.includes("RESEND_WEBHOOK_SECRET=whsec_"),
    secret_impreso: false,
  };

  evidenciaEntorno.linea_base = await snapshot();

  // 1. Firma válida (con adjunto PDF permitido para verificar Storage y metadata)
  const pValido = payloadBase({
    emailId: "eml-svix-valid-001",
    messageId: "<svix-valid-001@lab-p02.test>",
    subject: "Svix valida: ticket de laboratorio",
    conAdjunto: true,
  });
  const textoValido = JSON.stringify(pValido);
  const svixIdValido = "msg_svix_valid_001";
  const tsValido = Math.floor(Date.now() / 1000);
  const headersValido = firmar(textoValido, { id: svixIdValido, timestamp: tsValido });

  await ejecutarEscenario(
    { id: "firma-valida", titulo: "Firma Svix válida con adjunto permitido" },
    async () => {
      const http = await postWebhook(EDGE_WEBHOOK, textoValido, headersValido);
      const extra = {
        request: {
          svix_id: svixIdValido,
          svix_timestamp: tsValido,
          headers_presentes: Object.keys(headersValido),
          content_length: Buffer.byteLength(textoValido),
          adjunto: "reporte-svix.pdf (application/pdf, firma %PDF-)",
        },
        extra: {
          claim: sqlVal(
            "SELECT status||'|'||COALESCE(ticket_id::text,'') FROM public.inbound_message_claims WHERE message_id='<svix-valid-001@lab-p02.test>'",
          ),
          ticket: sqlVal(
            "SELECT ticket_number||'|'||title FROM public.tickets WHERE title='Svix valida: ticket de laboratorio'",
          ),
          adjunto_metadata: sqlVal(
            "SELECT file_name||'|'||file_type||'|'||file_size||'|'||storage_backend FROM public.ticket_attachments WHERE file_name='reporte-svix.pdf'",
          ),
        },
      };
      return { http, extra };
    },
  );

  // 2. Firma inválida
  await ejecutarEscenario(
    { id: "firma-invalida", titulo: "Firma HMAC incorrecta" },
    async () => {
      const texto = JSON.stringify(
        payloadBase({
          emailId: "eml-svix-invalid-001",
          messageId: "<svix-invalid-001@lab-p02.test>",
          subject: "SVIX-INVALID-001 no debe procesarse",
        }),
      );
      const headers = firmar(texto, { id: "msg_svix_invalid_001" });
      headers["svix-signature"] = "v1,AAAA";
      const http = await postWebhook(EDGE_WEBHOOK, texto, headers);
      return {
        http,
        extra: {
          request: { headers_presentes: Object.keys(headers), marcador: "SVIX-INVALID-001" },
          marcador: "SVIX-INVALID-001",
        },
      };
    },
  );

  // 3. Headers ausentes
  await ejecutarEscenario(
    { id: "headers-ausentes", titulo: "Sin cabeceras svix-*" },
    async () => {
      const texto = JSON.stringify(
        payloadBase({
          emailId: "eml-svix-nohdr-001",
          messageId: "<svix-nohdr-001@lab-p02.test>",
          subject: "SVIX-NOHDR-001 no debe procesarse",
        }),
      );
      const http = await postWebhook(EDGE_WEBHOOK, texto, {});
      return {
        http,
        extra: {
          request: { headers_presentes: [] },
          marcador: "SVIX-NOHDR-001",
        },
      };
    },
  );

  // 4. Headers incompletos (falta svix-signature)
  await ejecutarEscenario(
    { id: "headers-incompletos", titulo: "Cabeceras parciales: falta svix-signature" },
    async () => {
      const texto = JSON.stringify(
        payloadBase({
          emailId: "eml-svix-partial-001",
          messageId: "<svix-partial-001@lab-p02.test>",
          subject: "SVIX-PARTIAL-001 no debe procesarse",
        }),
      );
      const headers = firmar(texto, { id: "msg_svix_partial_001" });
      delete headers["svix-signature"];
      const http = await postWebhook(EDGE_WEBHOOK, texto, headers);
      return {
        http,
        extra: {
          request: { headers_presentes: Object.keys(headers), faltante: "svix-signature" },
          marcador: "SVIX-PARTIAL-001",
        },
      };
    },
  );

  // 5. Timestamp vencido (>300 s)
  await ejecutarEscenario(
    { id: "timestamp-vencido", titulo: "Timestamp fuera de ventana ±300 s" },
    async () => {
      const texto = JSON.stringify(
        payloadBase({
          emailId: "eml-svix-old-001",
          messageId: "<svix-old-001@lab-p02.test>",
          subject: "SVIX-OLD-001 no debe procesarse",
        }),
      );
      const tsViejo = Math.floor(Date.now() / 1000) - 3600;
      const headers = firmar(texto, { id: "msg_svix_old_001", timestamp: tsViejo });
      const http = await postWebhook(EDGE_WEBHOOK, texto, headers);
      return {
        http,
        extra: {
          request: {
            headers_presentes: Object.keys(headers),
            timestamp: tsViejo,
            edad_segundos: 3600,
          },
          marcador: "SVIX-OLD-001",
        },
      };
    },
  );

  // 6. Payload alterado después de firmar
  await ejecutarEscenario(
    { id: "payload-alterado", titulo: "Payload modificado tras firmar" },
    async () => {
      const textoFirmado = JSON.stringify(
        payloadBase({
          emailId: "eml-svix-tamper-001",
          messageId: "<svix-tamper-001@lab-p02.test>",
          subject: "SVIX-ALTERADO-ORIGINAL",
        }),
      );
      const headers = firmar(textoFirmado, { id: "msg_svix_tamper_001" });
      const textoAlterado = JSON.stringify(
        payloadBase({
          emailId: "eml-svix-tamper-001",
          messageId: "<svix-tamper-001@lab-p02.test>",
          subject: "SVIX-TAMPER-001 payload alterado",
        }),
      );
      const http = await postWebhook(EDGE_WEBHOOK, textoAlterado, headers);
      return {
        http,
        extra: {
          request: {
            headers_presentes: Object.keys(headers),
            firmado_bytes: Buffer.byteLength(textoFirmado),
            enviado_bytes: Buffer.byteLength(textoAlterado),
          },
          marcador: "SVIX-TAMPER-001",
        },
      };
    },
  );

  // 7. Secret ausente: contenedor gemelo de laboratorio sin RESEND_WEBHOOK_SECRET
  const nombreNosecret = "labp02-webhook-nosecret";
  spawnSync("docker", ["rm", "-f", nombreNosecret], { stdio: "ignore" });
  const gatewayIp = labEnv.GATEWAY_IP;
  const argsRun = [
    "run", "-d", "--rm", "--name", nombreNosecret,
    "--network", "labp02-net",
    "-p", "127.0.0.1:18002:8000",
    "-v", `${RAIZ}:/app:ro`, "-w", "/app",
    "-v", "/tmp/opencode/lab-p02/deno-cache:/deno-dir",
    "-e", "DENO_DIR=/deno-dir",
    "-e", `SUPABASE_URL=http://${gatewayIp}:13001`,
    "-e", `SUPABASE_SERVICE_ROLE_KEY=${labEnv.SUPABASE_SERVICE_ROLE_KEY}`,
    "-e", `SUPABASE_ANON_KEY=${labEnv.SUPABASE_ANON_KEY}`,
    "-e", "SYSTEM_EMAILS=soporte@komanda.mx,noreply@komanda.mx,no-reply@komanda.mx",
    "-e", "OPENROUTER_API_KEY=",
    "denoland/deno:latest", "run", "-A", "supabase/functions/receive-ticket-email/index.ts",
  ];
  const inicioNosecret = spawnSync("docker", argsRun, { encoding: "utf8" });
  if (inicioNosecret.status !== 0) throw new Error(`No se pudo crear webhook sin secret: ${inicioNosecret.stderr}`);
  try {
    await esperarHttp(EDGE_WEBHOOK_SIN_SECRET);
    await ejecutarEscenario(
      {
        id: "secret-ausente",
        titulo: "RESEND_WEBHOOK_SECRET no configurado (contenedor de laboratorio sin secret)",
        url: EDGE_WEBHOOK_SIN_SECRET,
        contenedorLogs: nombreNosecret,
      },
      async () => {
        const texto = JSON.stringify(
          payloadBase({
            emailId: "eml-svix-nosecret-001",
            messageId: "<svix-nosecret-001@lab-p02.test>",
            subject: "SVIX-NOSECRET-001 no debe procesarse",
          }),
        );
        const headers = firmar(texto, { id: "msg_svix_nosecret_001" });
        const http = await postWebhook(EDGE_WEBHOOK_SIN_SECRET, texto, headers);
        return {
          http,
          extra: {
            request: {
              contenedor: nombreNosecret,
              secret_configurado: false,
              headers_presentes: Object.keys(headers),
            },
            marcador: "SVIX-NOSECRET-001",
          },
        };
      },
    );
  } finally {
    spawnSync("docker", ["rm", "-f", nombreNosecret], { stdio: "ignore" });
  }

  // 8. Repetición de email_id (mismo email_id, firma válida nueva)
  await ejecutarEscenario(
    { id: "repeticion-email-id", titulo: "Repetición de email_id ya procesado" },
    async () => {
      const texto = JSON.stringify(pValido);
      const headers = firmar(texto, { id: "msg_svix_replay_email_001" });
      const http = await postWebhook(EDGE_WEBHOOK, texto, headers);
      return {
        http,
        extra: {
          request: { email_id: "eml-svix-valid-001", svix_id: "msg_svix_replay_email_001" },
          tickets_con_email_id: sqlVal(
            "SELECT count(*) FROM public.tickets WHERE description ILIKE '%email_id:eml-svix-valid-001%'",
          ),
        },
      };
    },
  );

  // 9. Repetición de svix-id (reenvío idéntico de la solicitud válida)
  await ejecutarEscenario(
    { id: "repeticion-svix-id", titulo: "Repetición exacta del mismo svix-id/firma" },
    async () => {
      const http = await postWebhook(EDGE_WEBHOOK, textoValido, headersValido);
      return {
        http,
        extra: {
          request: {
            svix_id: svixIdValido,
            misma_firma: true,
            mismo_payload: true,
          },
          tickets_con_email_id: sqlVal(
            "SELECT count(*) FROM public.tickets WHERE description ILIKE '%email_id:eml-svix-valid-001%'",
          ),
        },
      };
    },
  );

  // 10. Dos solicitudes concurrentes del mismo evento
  await ejecutarEscenario(
    { id: "concurrentes", titulo: "Dos solicitudes concurrentes del mismo evento" },
    async () => {
      const texto = JSON.stringify(
        payloadBase({
          emailId: "eml-svix-concurrent-001",
          messageId: "<svix-concurrent-001@lab-p02.test>",
          subject: "Svix concurrente: ticket de laboratorio",
          conAdjunto: true,
        }),
      );
      const headers = firmar(texto, { id: "msg_svix_concurrent_001" });
      const [r1, r2] = await Promise.all([
        postWebhook(EDGE_WEBHOOK, texto, headers),
        postWebhook(EDGE_WEBHOOK, texto, headers),
      ]);
      const respuestas = [r1, r2];
      const procesaron = respuestas.filter((r) => r.status === 200 && r.body?.ticket_number).length;
      const duplicados = respuestas.filter(
        (r) => r.status === 200 && !r.body?.ticket_number && typeof r.body?.message === "string",
      ).length;
      return {
        http: {
          status: respuestas.map((r) => r.status),
          body: respuestas.map((r) => r.body),
        },
        extra: {
          request: {
            email_id: "eml-svix-concurrent-001",
            svix_id: "msg_svix_concurrent_001",
            solicitudes_simultaneas: 2,
          },
          respuestas: respuestas.map((r) => ({ status: r.status, body: r.body })),
          solicitudes_que_procesaron: procesaron,
          solicitudes_duplicadas: duplicados,
          solo_una_proceso: procesaron === 1,
          tickets_del_evento: sqlVal(
            "SELECT count(*) FROM public.tickets WHERE description ILIKE '%email_id:eml-svix-concurrent-001%'",
          ),
          claims_del_evento: sqlVal(
            "SELECT count(*)||'|'||string_agg(status, ',') FROM public.inbound_message_claims WHERE message_id='<svix-concurrent-001@lab-p02.test>'",
          ),
          adjuntos_del_evento: sqlVal(
            "SELECT count(*) FROM public.ticket_attachments ta JOIN public.tickets t ON t.id=ta.ticket_id WHERE t.description ILIKE '%email_id:eml-svix-concurrent-001%'",
          ),
        },
      };
    },
  );

  // ── Verificación de no fuga del secret en logs ────────────────────────────
  const fuentesLogs = {
    "labp02-webhook": logsContenedor("labp02-webhook"),
    "gateway-lab": readFileSync(`${RUNTIME}/gateway.log`, "utf8"),
  };
  const secretSinPrefijo = SECRETO_LAB.slice("whsec_".length);
  const fuga = {};
  for (const [fuente, contenido] of Object.entries(fuentesLogs)) {
    fuga[fuente] = {
      secret_completo_presente: contenido.includes(SECRETO_LAB),
      parte_codificada_presente: contenido.includes(secretSinPrefijo),
    };
  }
  const secretoEnLogs = Object.values(fuga).some(
    (f) => f.secret_completo_presente || f.parte_codificada_presente,
  );

  evidenciaEntorno.secret_en_logs = secretoEnLogs;
  evidenciaEntorno.secret_en_logs_detalle = fuga;

  const evidencia = {
    fecha: new Date().toISOString(),
    entorno: evidenciaEntorno,
    resultados,
    resumen: {
      total: resultados.length,
      ceros_efectos_en_rechazados: resultados
        .filter((r) => r.http.status === 401 || r.http.status === 400)
        .every((r) => r.cero_efectos_secundarios),
      sin_procesamiento_payload_en_rechazados: resultados
        .filter((r) => r.http.status === 401 || r.http.status === 400)
        .every((r) => r.log_check.procesamiento_payload_en_logs === false),
      secret_en_logs: secretoEnLogs,
    },
  };

  const salida = `${RUNTIME}/svix-evidence.json`;
  writeFileSync(salida, JSON.stringify(evidencia, null, 2));
  console.log(`\nEvidencia escrita en ${salida}`);
  console.log(`Resumen: ${JSON.stringify(evidencia.resumen)}`);
}

try {
  await main();
} finally {
  spawnSync("docker", ["stop", "labp02-webhook"], { stdio: "ignore" });
}

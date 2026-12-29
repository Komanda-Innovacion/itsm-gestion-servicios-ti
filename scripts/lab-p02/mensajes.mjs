#!/usr/bin/env node
// =============================================================================
// LABORATORIO P0.2 — Generador de mensajes MIME de prueba.
//
// Escribe ficheros .eml crudos al Maildir del laboratorio (host) para que
// Dovecot los sirva por IMAP. Todos los mensajes son sintéticos del lab
// (remitentes @lab-p02.test); ninguno proviene de buzones reales.
//
// Uso (importado por scenarios.mjs) o directo:
//   node mensajes.mjs listar
// =============================================================================

import { writeFileSync, mkdirSync } from "node:fs";

const MAILDIR = "/tmp/opencode/lab-p02/maildir/new";
mkdirSync(MAILDIR, { recursive: true });

export function inyectarMensaje(nombre, eml) {
  const ruta = `${MAILDIR}/${nombre}.eml`;
  writeFileSync(ruta, eml.replace(/\n/g, "\r\n"));
  return ruta;
}

export function mensajeSimple({ messageId, from = "cliente@lab-p02.test", subject, fecha }) {
  return [
    `From: ${from}`,
    "To: soporte@lab-p02.test",
    `Subject: ${subject}`,
    `Date: ${fecha ?? "Mon, 21 Dec 2026 10:00:00 +0000"}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    `Hola, necesito ayuda con: ${subject}. Enviado desde el laboratorio P0.2.`,
    "",
  ].join("\n");
}

export function mensajeRespuesta({
  messageId, inReplyTo, references = [], from = "cliente@lab-p02.test", subject, fecha, cuerpo,
}) {
  return [
    `From: ${from}`,
    "To: soporte@lab-p02.test",
    `Subject: ${subject}`,
    `Date: ${fecha ?? "Mon, 21 Dec 2026 11:00:00 +0000"}`,
    `Message-ID: ${messageId}`,
    `In-Reply-To: ${inReplyTo}`,
    `References: ${[...references, inReplyTo].join(" ")}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    cuerpo ?? "Esta es una respuesta dentro del hilo.",
    "",
  ].join("\n");
}

export function mensajeConAdjunto({
  messageId,
  from = "cliente@lab-p02.test",
  subject,
  fecha,
  adjuntos = [],
  contenidoBase64,
  contentTypeAdjunto = "application/pdf",
  nombreAdjunto = "reporte.pdf",
}) {
  const partes = [
    `From: ${from}`,
    "To: soporte@lab-p02.test",
    `Subject: ${subject}`,
    `Date: ${fecha ?? "Mon, 21 Dec 2026 12:00:00 +0000"}`,
    `Message-ID: ${messageId}`,
    "MIME-Version: 1.0",
    'Content-Type: multipart/mixed; boundary="LIMITE-P02"',
    "",
    "--LIMITE-P02",
    "Content-Type: text/plain; charset=utf-8",
    "",
    `Adjunto el documento solicitado (${subject}).`,
    "",
  ];
  for (const adjunto of adjuntos.length > 0 ? adjuntos : [{
    nombre: nombreAdjunto,
    tipo: contentTypeAdjunto,
    contenido: contenidoBase64,
  }]) {
    partes.push(
      "--LIMITE-P02",
      `Content-Type: ${adjunto.tipo}; name="${adjunto.nombre}"`,
      `Content-Disposition: attachment; filename="${adjunto.nombre}"`,
      "Content-Transfer-Encoding: base64",
      "",
      (adjunto.contenido ?? "").match(/.{1,76}/g)?.join("\r\n") ?? "",
      "",
    );
  }
  partes.push("--LIMITE-P02--", "");
  return partes.join("\n");
}

// PDF mínimo válido con cabecera %PDF- (la firma que exige hasExpectedSignature).
export function pdfLaboratorio(texto = "Laboratorio P0.2") {
  const contenido = `%PDF-1.4\n%${texto}\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\nxref\n0 4\ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n10\n%%EOF\n`;
  return Buffer.from(contenido, "utf8").toString("base64");
}

export function imagenPngLaboratorio() {
  // PNG 1x1 (firma correcta: 89 50 4E 47 0D 0A 1A 0A)
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63fcffff3f0300050201f3d2c9e30000000049454e44ae426082",
    "hex",
  ).toString("base64");
}

if (process.argv[2] === "demo") {
  const ruta = inyectarMensaje(
    "lab-demo-001",
    mensajeSimple({ messageId: "<demo-001@lab-p02.test>", subject: "Mensaje demo del laboratorio" }),
  );
  console.log(`Inyectado: ${ruta}`);
}

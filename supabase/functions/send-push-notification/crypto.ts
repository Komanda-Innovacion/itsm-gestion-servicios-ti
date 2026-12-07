/**
 * Cifrado de mensajes Web Push — RFC 8291 (Message Encryption) y RFC 8188
 * (codificación de contenido "aes128gcm").
 *
 * Este módulo usa exclusivamente WebCrypto (`crypto.subtle`) y `btoa`/`atob`:
 * no importa APIs específicas de Deno. Por eso el MISMO código se ejecuta en
 * la Edge Function (Deno) y en la suite de pruebas (Node/Vitest), lo que
 * permite validarlo contra el vector oficial del RFC 8291 Apéndice A.
 */

export interface PushKeyPair {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
}

const TEXT_ENCODER = new TextEncoder();

/** Prefijos de las etiquetas HKDF (sin el separador NUL). */
const WEBPUSH_INFO = "WebPush: info";
const CEK_INFO = "Content-Encoding: aes128gcm";
const NONCE_INFO = "Content-Encoding: nonce";

/** Máximo de texto plano por mensaje Web Push (RFC 8291 §4). */
export const MAX_PLAINTEXT_BYTES = 3993;

/** Tamaño de registro que se anuncia en la cabecera aes128gcm. */
const RECORD_SIZE = 4096;

/** Cabecera aes128gcm con keyid de 65 octetos: salt(16)+rs(4)+idlen(1)+keyid(65). */
const HEADER_BYTES = 16 + 4 + 1 + 65;

export function base64UrlEncode(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? TEXT_ENCODER.encode(data) : data;
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlDecodeToBytes(base64Url: string): Uint8Array {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Codificación DER del largo de un elemento (suficiente para claves EC). */
function derLength(length: number): Uint8Array {
  if (length < 0x80) return new Uint8Array([length]);
  if (length < 0x100) return new Uint8Array([0x81, length]);
  return new Uint8Array([0x82, (length >> 8) & 0xff, length & 0xff]);
}

function derSequence(...parts: Uint8Array[]): Uint8Array {
  const body = concatBytes(...parts);
  return concatBytes(new Uint8Array([0x30]), derLength(body.length), body);
}

/** AlgorithmIdentifier de P-256 (OID ecPublicKey + OID prime256v1). */
const P256_ALGORITHM_ID = new Uint8Array([
  0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01, 0x06, 0x08, 0x2a, 0x86, 0x48,
  0xce, 0x3d, 0x03, 0x01, 0x07,
]);

/** PKCS#8 a partir de un escalar privado de 32 bytes (formato de web-push). */
function pkcs8FromRawScalar(scalar: Uint8Array): Uint8Array {
  // El OCTET STRING del PKCS#8 debe contener la estructura ECPrivateKey
  // (SEQUENCE), no un OCTET STRING suelto: si no, `importKey` la rechaza.
  const sec1 = derSequence(
    new Uint8Array([0x02, 0x01, 0x01]),
    concatBytes(new Uint8Array([0x04, 0x20]), scalar),
  );
  return pkcs8FromSec1(sec1);
}

/** Reconstruye el PKCS#8 con la clave pública embebida (PKCS#8 v2). */
export function pkcs8WithPublicKey(scalar: Uint8Array, point: Uint8Array): Uint8Array {
  const sec1 = derSequence(
    new Uint8Array([0x02, 0x01, 0x01]),
    concatBytes(new Uint8Array([0x04, 0x20]), scalar),
    // [1] publicKey: BIT STRING (0 bits sin usar) con el punto sin comprimir.
    new Uint8Array([0xa1, 0x44, 0x03, 0x42, 0x00]),
    point,
  );
  return pkcs8FromSec1(sec1);
}

/**
 * Importa la clave privada VAPID para firmar.
 *
 * `crypto.subtle.sign` en Deno (ring/aws-lc) rechaza con «InvalidEncoding» las
 * claves PKCS#8 que no llevan la clave pública embebida, aunque `importKey`
 * las acepte. Por eso se normaliza a PKCS#8 v2: se lee el punto público con
 * `exportKey("jwk")` y se vuelve a importar con el punto incluido.
 */
async function importVapidSigningKey(privateKeyBase64: string): Promise<CryptoKey> {
  const { der } = normalizeVapidPrivateKey(privateKeyBase64);
  const base = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign"],
  );

  const jwk = await crypto.subtle.exportKey("jwk", base);
  if (!jwk.d || !jwk.x || !jwk.y) return base;

  const d = base64UrlDecodeToBytes(jwk.d);
  const scalar = new Uint8Array(32);
  scalar.set(d, 32 - d.length);
  const point = concatBytes(
    new Uint8Array([0x04]),
    base64UrlDecodeToBytes(jwk.x),
    base64UrlDecodeToBytes(jwk.y),
  );

  try {
    return await crypto.subtle.importKey(
      "pkcs8",
      pkcs8WithPublicKey(scalar, point),
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign"],
    );
  } catch {
    // Navegadores/Node aceptan el DER sin la clave pública.
    return base;
  }
}

/** PKCS#8 a partir de una clave SEC1 («EC PRIVATE KEY», lo que genera OpenSSL). */
function pkcs8FromSec1(sec1: Uint8Array): Uint8Array {
  return derSequence(
    new Uint8Array([0x02, 0x01, 0x00]),
    P256_ALGORITHM_ID,
    concatBytes(new Uint8Array([0x04]), derLength(sec1.length), sec1),
  );
}

function decodeAnyBase64(value: string): Uint8Array {
  const compact = value.replace(/\s+/g, "");
  if (/^[A-Za-z0-9+/=]+$/.test(compact)) {
    const binary = atob(compact);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  return base64UrlDecodeToBytes(compact);
}

/**
 * Normaliza la clave privada VAPID al PKCS#8 DER que exige WebCrypto.
 *
 * El secreto de producción se configuró a mano, así que no se asume un único
 * formato. Se aceptan los tres habituales:
 *   - PKCS#8 DER en base64/base64url, con o sin cabeceras PEM
 *   - SEC1 «EC PRIVATE KEY» (openssl ecparam -genkey)
 *   - escalar crudo de 32 bytes (`web-push generate-vapid-keys`)
 *
 * Devuelve también el formato detectado para poder registrarlo sin exponer la
 * clave.
 */
export function normalizeVapidPrivateKey(input: string): { der: Uint8Array; format: string } {
  const value = input.trim().replace(/^["']|["']$/g, "");
  if (!value) throw new Error("Clave privada VAPID vacía");

  if (value.includes("-----BEGIN")) {
    const body = value.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    return { der: decodeAnyBase64(body), format: "pem" };
  }

  const bytes = decodeAnyBase64(value);
  // Al exportar un escalar, algunas implementaciones (WebCrypto incluido)
  // omiten los ceros a la izquierda: se rellena a 32 octetos.
  if (bytes.length > 0 && bytes.length <= 32) {
    const scalar = new Uint8Array(32);
    scalar.set(bytes, 32 - bytes.length);
    return { der: pkcs8FromRawScalar(scalar), format: "raw-32" };
  }
  if (
    bytes.length > 32 &&
    bytes[0] === 0x30 &&
    bytes[2] === 0x02 &&
    bytes[3] === 0x01 &&
    bytes[4] === 0x01
  ) {
    return { der: pkcs8FromSec1(bytes), format: "sec1" };
  }
  return { der: bytes, format: `der-${bytes.length}` };
}

export async function hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, data);
  return new Uint8Array(sig);
}

/** HKDF-SHA-256 (RFC 5869) con extract + expand. */
export async function hkdf(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  const prk = await hmacSha256(salt.length === 0 ? new Uint8Array(32) : salt, ikm);
  const N = Math.ceil(length / 32);
  const okm = new Uint8Array(N * 32);
  let t = new Uint8Array(0);
  for (let i = 1; i <= N; i++) {
    const data = new Uint8Array(t.length + info.length + 1);
    data.set(t, 0);
    data.set(info, t.length);
    data[data.length - 1] = i;
    t = await hmacSha256(prk, data);
    okm.set(t, (i - 1) * 32);
  }
  return okm.slice(0, length);
}

/** ECDH P-256: deriva 32 bytes a partir de una clave pública raw y una privada PKCS#8 o raw. */
export async function ecdhDeriveBits(
  publicKeyBytes: Uint8Array,
  privateKeyBytes: Uint8Array,
): Promise<Uint8Array> {
  const pubKey = await crypto.subtle.importKey(
    "raw",
    publicKeyBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );

  const isPkcs8 = privateKeyBytes[0] === 0x30;
  const privKey = await crypto.subtle.importKey(
    isPkcs8 ? "pkcs8" : "raw",
    privateKeyBytes,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveBits"],
  );

  const sharedBits = await crypto.subtle.deriveBits({ name: "ECDH", public: pubKey }, privKey, 256);
  return new Uint8Array(sharedBits);
}

/** Exporta una clave pública ECDH al punto sin comprimir de 65 octetos (0x04 || X || Y). */
async function exportRawPublicKey(publicKey: CryptoKey): Promise<Uint8Array> {
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));
  if (raw.length === 65 && raw[0] === 0x04) return raw;

  // Algunos motores no soportan exportKey("raw") para claves ECDH.
  const jwk = await crypto.subtle.exportKey("jwk", publicKey);
  if (!jwk.x || !jwk.y) {
    throw new Error("No se pudo exportar la clave pública ECDH del servidor");
  }
  const point = new Uint8Array(65);
  point[0] = 0x04;
  point.set(base64UrlDecodeToBytes(jwk.x), 1);
  point.set(base64UrlDecodeToBytes(jwk.y), 33);
  return point;
}

export async function generatePushKeyPair(): Promise<PushKeyPair> {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]);
  return { publicKey: pair.publicKey, privateKey: pair.privateKey };
}

/**
 * Cifra un payload Web Push con salt y par de claves del servidor explícitos.
 * Expuesta para poder reproducir el vector oficial del RFC 8291.
 *
 * Formato de salida (RFC 8188 §2.1):
 *   salt(16) || rs(4, big-endian) || idlen(1) || keyid(65) || ciphertext
 */
export async function encryptPayloadWithKeys(
  payload: string,
  p256dh: string,
  authSecret: string,
  salt: Uint8Array,
  serverKeyPair: PushKeyPair,
): Promise<Uint8Array> {
  if (salt.length !== 16) {
    throw new Error(`salt inválido: ${salt.length} octetos (esperado 16)`);
  }

  const payloadBytes = TEXT_ENCODER.encode(payload);
  if (payloadBytes.length > MAX_PLAINTEXT_BYTES) {
    throw new Error(
      `payload demasiado grande: ${payloadBytes.length} octetos (máximo ${MAX_PLAINTEXT_BYTES})`,
    );
  }

  const uaPublicKey = base64UrlDecodeToBytes(p256dh);
  if (uaPublicKey.length !== 65 || uaPublicKey[0] !== 0x04) {
    throw new Error("p256dh inválido: se esperaba un punto P-256 sin comprimir de 65 octetos");
  }

  const authBytes = base64UrlDecodeToBytes(authSecret);
  if (authBytes.length !== 16) {
    throw new Error(`auth inválido: ${authBytes.length} octetos (esperado 16)`);
  }

  const asPublicKey = await exportRawPublicKey(serverKeyPair.publicKey);
  const asPrivateKeyPkcs8 = new Uint8Array(
    await crypto.subtle.exportKey("pkcs8", serverKeyPair.privateKey),
  );

  // RFC 8291 §3.1: ecdh_secret = ECDH(as_private, ua_public)
  const ecdhSecret = await ecdhDeriveBits(uaPublicKey, asPrivateKeyPkcs8);

  // RFC 8291 §3.3: PRK_key = HMAC-SHA-256(auth_secret, ecdh_secret)
  const prkKey = await hmacSha256(authBytes, ecdhSecret);

  // RFC 8291 §3.4:
  //   key_info = "WebPush: info" || 0x00 || ua_public || as_public
  //   IKM      = HMAC-SHA-256(PRK_key, key_info || 0x01)
  const ikm = await hmacSha256(
    prkKey,
    concatBytes(
      TEXT_ENCODER.encode(WEBPUSH_INFO),
      new Uint8Array([0x00]),
      uaPublicKey,
      asPublicKey,
      new Uint8Array([0x01]),
    ),
  );

  // RFC 8188 §2.1:
  //   CEK   = HKDF(salt, IKM, "Content-Encoding: aes128gcm" || 0x00, 16)
  //   NONCE = HKDF(salt, IKM, "Content-Encoding: nonce" || 0x00, 12)
  const cek = await hkdf(
    ikm,
    salt,
    concatBytes(TEXT_ENCODER.encode(CEK_INFO), new Uint8Array([0x00])),
    16,
  );
  const nonce = await hkdf(
    ikm,
    salt,
    concatBytes(TEXT_ENCODER.encode(NONCE_INFO), new Uint8Array([0x00])),
    12,
  );

  // El último (y único) registro lleva el delimitador de padding 0x02 (RFC 8188 §2).
  const plaintext = concatBytes(payloadBytes, new Uint8Array([0x02]));

  // AES-128-GCM: el NONCE de 12 octetos se usa directamente como IV.
  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, plaintext),
  );

  const record = new Uint8Array(HEADER_BYTES + ciphertext.length);
  record.set(salt, 0);
  new DataView(record.buffer).setUint32(16, RECORD_SIZE, false);
  record[20] = asPublicKey.length;
  record.set(asPublicKey, 21);
  record.set(ciphertext, HEADER_BYTES);
  return record;
}

/** Cifra un payload Web Push generando salt y par de claves efímero (uso normal). */
export async function encryptPayload(
  payload: string,
  p256dh: string,
  authSecret: string,
): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const serverKeyPair = await generatePushKeyPair();
  return encryptPayloadWithKeys(payload, p256dh, authSecret, salt, serverKeyPair);
}

/**
 * Crea el JWT VAPID (RFC 8292) firmado con la clave privada PKCS#8 en base64.
 *
 * La firma se emite en formato raw (r || s, P1363), que es el que acepta FCM;
 * se comprobó empíricamente que FCM rechaza la variante DER (RFC 7515) con
 * HTTP 403 "invalid JWT".
 */
export async function createVapidJwt(
  audience: string,
  subject: string,
  privateKeyBase64: string,
): Promise<string> {
  const header = { alg: "ES256", typ: "JWT" };
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    aud: audience,
    exp: now + 43200,
    sub: subject,
  };

  const headerB64 = base64UrlEncode(JSON.stringify(header));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const unsignedToken = `${headerB64}.${payloadB64}`;

  const privateKey = await importVapidSigningKey(privateKeyBase64);

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    TEXT_ENCODER.encode(unsignedToken),
  );

  return `${unsignedToken}.${base64UrlEncode(new Uint8Array(signature))}`;
}

/** Deriva la clave pública VAPID (base64url, sin comprimir) desde la privada PKCS#8. */
export async function derivePublicKeyFromPkcs8(pkcs8Base64: string): Promise<string> {
  const privateKey = await importVapidSigningKey(pkcs8Base64);
  const jwk = await crypto.subtle.exportKey("jwk", privateKey);
  // Reimportar como clave pública para poder exportar el punto raw.
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y },
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["verify"],
  );
  const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));
  return base64UrlEncode(rawKey);
}

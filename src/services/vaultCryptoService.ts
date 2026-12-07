/**
 * vaultCryptoService — Criptografía E2E de la bóveda (WebCrypto, sin dependencias).
 *
 * Modelo:
 * - DEK (AES-256-GCM) única por bóveda, generada con getRandomValues.
 * - La DEK se envuelve (AES-KW) con una KEK derivada por admin:
 *   KEK = PBKDF2(masterPassword, salt, 600k, SHA-256).
 * - Cada campo sensible se cifra con la DEK y un IV aleatorio de 12 bytes.
 * - La master password y la DEK solo viven en memoria; nunca en localStorage.
 */

export const VAULT_PBKDF2_ITERATIONS = 600_000;
export const VAULT_ALGO = "PBKDF2-SHA256/AES-KW-256/AES-GCM-256";
const IV_BYTES = 12;

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function ensureSubtle(): SubtleCrypto {
  if (!crypto?.subtle) {
    throw new Error("WebCrypto no disponible. Usa un contexto seguro (HTTPS o localhost).");
  }
  return crypto.subtle;
}

export function generateSaltB64(bytes = 16): string {
  return bufToB64(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function generateDEK(): Promise<CryptoKey> {
  return ensureSubtle().generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

export async function exportDEKRaw(dek: CryptoKey): Promise<string> {
  const raw = await ensureSubtle().exportKey("raw", dek);
  return bufToB64(raw);
}

export async function importDEKRaw(rawB64: string): Promise<CryptoKey> {
  return ensureSubtle().importKey(
    "raw",
    b64ToBytes(rawB64),
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

export async function deriveKEK(
  masterPassword: string,
  saltB64: string,
  iterations = VAULT_PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const subtle = ensureSubtle();
  const baseKey = await subtle.importKey(
    "raw",
    new TextEncoder().encode(masterPassword),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: b64ToBytes(saltB64),
      iterations,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-KW", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}

export async function wrapDEK(dek: CryptoKey, kek: CryptoKey): Promise<string> {
  const wrapped = await ensureSubtle().wrapKey("raw", dek, kek, "AES-KW");
  return bufToB64(wrapped);
}

export async function unwrapDEK(wrappedB64: string, kek: CryptoKey): Promise<CryptoKey> {
  return ensureSubtle().unwrapKey(
    "raw",
    b64ToBytes(wrappedB64),
    kek,
    "AES-KW",
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

/** Cifra texto con la DEK. Resultado: base64(IV 12B || ciphertext). */
export async function encryptField(dek: CryptoKey, plaintext: string): Promise<string> {
  const subtle = ensureSubtle();
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ct = await subtle.encrypt(
    { name: "AES-GCM", iv },
    dek,
    new TextEncoder().encode(plaintext),
  );
  const combined = new Uint8Array(IV_BYTES + ct.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(ct), IV_BYTES);
  return bufToB64(combined);
}

/** Descifra un blob producido por encryptField. */
export async function decryptField(dek: CryptoKey, blob: string): Promise<string> {
  const combined = b64ToBytes(blob);
  if (combined.length <= IV_BYTES) throw new Error("Blob cifrado inválido.");
  const iv = combined.slice(0, IV_BYTES);
  const ct = combined.slice(IV_BYTES);
  const pt = await ensureSubtle().decrypt({ name: "AES-GCM", iv }, dek, ct);
  return new TextDecoder().decode(pt);
}

/**
 * Índice ciego para búsqueda sin revelar: HMAC-SHA256(DEK, texto) truncado.
 * Permite filtrar por título/usuario sin guardarlos en claro.
 */
export async function blindIndex(dek: CryptoKey, text: string): Promise<string> {
  const subtle = ensureSubtle();
  const raw = new Uint8Array(await subtle.exportKey("raw", dek));
  const hmacKey = await subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await subtle.sign(
    "HMAC",
    hmacKey,
    new TextEncoder().encode(text.trim().toLowerCase()),
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

export interface PasswordOptions {
  length?: number;
  symbols?: boolean;
  excludeAmbiguous?: boolean;
}

const LOWER = "abcdefghijkmnopqrstuvwxyz";
const LOWER_FULL = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const UPPER_FULL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "23456789";
const DIGITS_FULL = "0123456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{};:,.<>?";

/** Genera contraseñas con CSPRNG (crypto.getRandomValues). */
export function generatePassword(opts: PasswordOptions = {}): string {
  const { length = 20, symbols = true, excludeAmbiguous = true } = opts;
  let pool = (excludeAmbiguous ? LOWER : LOWER_FULL) + (excludeAmbiguous ? UPPER : UPPER_FULL);
  pool += excludeAmbiguous ? DIGITS : DIGITS_FULL;
  if (symbols) pool += SYMBOLS;
  const rand = crypto.getRandomValues(new Uint32Array(length));
  let out = "";
  for (let i = 0; i < length; i++) out += pool[rand[i] % pool.length];
  return out;
}

// ---- TOTP (RFC 6238, SHA-1, 30s, 6 dígitos) ----

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function normalizeTotpSecret(secret: string): string {
  return secret.trim().replace(/\s+/g, "").replace(/=+$/, "").toUpperCase();
}

function base32Decode(input: string): Uint8Array {
  const clean = normalizeTotpSecret(input);
  if (!/^[A-Z2-7]*$/.test(clean) || clean.length === 0) {
    throw new Error("Secreto TOTP inválido (debe ser Base32).");
  }
  let bits = "";
  for (const ch of clean) bits += BASE32_ALPHABET.indexOf(ch).toString(2).padStart(5, "0");
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return new Uint8Array(out);
}

/** Código TOTP actual de 6 dígitos para un secreto Base32. */
export async function totpCode(secret: string, atMs = Date.now()): Promise<string> {
  const subtle = ensureSubtle();
  const keyBytes = base32Decode(secret);
  const counter = Math.floor(atMs / 1000 / 30);
  const msg = new Uint8Array(8);
  const view = new DataView(msg.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);
  const hmacKey = await subtle.importKey("raw", keyBytes, { name: "HMAC", hash: "SHA-1" }, false, [
    "sign",
  ]);
  const hmac = new Uint8Array(await subtle.sign("HMAC", hmacKey, msg));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (code % 1_000_000).toString().padStart(6, "0");
}

export function totpSecondsRemaining(atMs = Date.now()): number {
  return 30 - (Math.floor(atMs / 1000) % 30);
}

/** URI otpauth:// para mostrar como QR o copiar a la app autenticadora. */
export function totpProvisioningUri(
  secret: string,
  label: string,
  issuer = "GrupoHorizonte",
): string {
  const l = encodeURIComponent(label);
  const i = encodeURIComponent(issuer);
  return `otpauth://totp/${i}:${l}?secret=${normalizeTotpSecret(secret)}&issuer=${i}&algorithm=SHA1&digits=6&period=30`;
}

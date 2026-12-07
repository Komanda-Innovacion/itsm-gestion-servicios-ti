/**
 * Pruebas del cifrado Web Push (RFC 8291 / RFC 8188) del módulo REAL que usa
 * la Edge Function `send-push-notification`.
 *
 * Cobertura:
 *  - Vector oficial RFC 8291 Apéndice A, byte a byte.
 *  - Valores intermedios oficiales (ECDH, PRK_key, IKM, CEK, NONCE).
 *  - Round-trip con una implementación independiente de referencia (http_ece).
 *  - Unicode, payload vacío y límite de 3993 octetos.
 *  - Integridad: ciphertext o etiqueta alterados se rechazan.
 *  - Estructura de la cabecera aes128gcm.
 *  - Contrato VAPID: JWT ES256 con firma raw P1363 (la que acepta FCM).
 */
import { describe, it, expect } from "vite-plus/test";
import { createECDH } from "node:crypto";
import ece from "http_ece";
import {
  base64UrlDecodeToBytes,
  base64UrlEncode,
  createVapidJwt,
  derivePublicKeyFromPkcs8,
  ecdhDeriveBits,
  encryptPayload,
  encryptPayloadWithKeys,
  hkdf,
  hmacSha256,
  normalizeVapidPrivateKey,
  pkcs8WithPublicKey,
  type PushKeyPair,
} from "../supabase/functions/send-push-notification/crypto.ts";

// ---------------------------------------------------------------- fixtures
/** Vector oficial RFC 8291 §5 y Apéndice A. */
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  ua_public:
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  ua_private: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  as_public:
    "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  as_private: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth_secret: "BTBZMqHH6r4Tts7J_aSIgg",
  expected_body:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
  ecdh_secret: "kyrL1jIIOHEzg3sM2ZWRHDRB62YACZhhSlknJ672kSs",
  prk_key: "Snr3JMxaHVDXHWJn5wdC52WjpCtd2EIEGBykDcZW32k",
  ikm: "S4lYMb_L0FxCeq0WhDx813KgSYqU26kOyzWUdsXYyrg",
  cek: "oIhVW04MRdy2XN9CiKLxTg",
  nonce: "4h_95klXJ5E_qnoN",
};

function concat(...parts: Uint8Array[]): Uint8Array {
  return new Uint8Array(Buffer.concat(parts.map((p) => Buffer.from(p))));
}

/** Importa el par de claves del servidor del vector RFC como CryptoKey ECDH. */
async function fixedServerKeyPair(): Promise<PushKeyPair> {
  const privateRaw = base64UrlDecodeToBytes(RFC.as_private);
  const publicRaw = base64UrlDecodeToBytes(RFC.as_public);
  const x = base64UrlEncode(publicRaw.subarray(1, 33));
  const y = base64UrlEncode(publicRaw.subarray(33, 65));
  const privateKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x, y, d: base64UrlEncode(privateRaw) },
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const publicKey = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x, y },
    { name: "ECDH", namedCurve: "P-256" },
    true,
    [],
  );
  return { privateKey, publicKey };
}

/** Genera un par de claves de usuario (UA) como el que crea el navegador. */
async function generateUserAgentKeys(): Promise<{ p256dh: string; privateRaw: Uint8Array }> {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ]);
  const publicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return {
    p256dh: base64UrlEncode(publicRaw),
    privateRaw: base64UrlDecodeToBytes(jwk.d as string),
  };
}

/** Descifra con la implementación de referencia (http_ece, la de web-push). */
function decryptWithReference(
  record: Uint8Array,
  uaPrivateRaw: Uint8Array,
  authSecret: string,
): Buffer {
  const ua = createECDH("prime256v1");
  ua.setPrivateKey(Buffer.from(uaPrivateRaw));
  return ece.decrypt(Buffer.from(record), {
    version: "aes128gcm",
    privateKey: ua,
    authSecret,
  });
}

function randomAuthSecret(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));
}

// ------------------------------------------------------------------- tests
describe("crypto.ts — RFC 8291 / RFC 8188", () => {
  it("genera exactamente el cuerpo cifrado del vector oficial RFC 8291 Apéndice A", async () => {
    const record = await encryptPayloadWithKeys(
      RFC.plaintext,
      RFC.ua_public,
      RFC.auth_secret,
      base64UrlDecodeToBytes(RFC.salt),
      await fixedServerKeyPair(),
    );
    expect(base64UrlEncode(record)).toBe(RFC.expected_body);
  });

  it("reproduce todos los valores intermedios oficiales del RFC 8291", async () => {
    const pair = await fixedServerKeyPair();
    const asPrivatePkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));

    const ecdhSecret = await ecdhDeriveBits(base64UrlDecodeToBytes(RFC.ua_public), asPrivatePkcs8);
    expect(base64UrlEncode(ecdhSecret)).toBe(RFC.ecdh_secret);

    const prkKey = await hmacSha256(base64UrlDecodeToBytes(RFC.auth_secret), ecdhSecret);
    expect(base64UrlEncode(prkKey)).toBe(RFC.prk_key);

    const ikm = await hmacSha256(
      prkKey,
      concat(
        new TextEncoder().encode("WebPush: info"),
        new Uint8Array([0x00]),
        base64UrlDecodeToBytes(RFC.ua_public),
        base64UrlDecodeToBytes(RFC.as_public),
        new Uint8Array([0x01]),
      ),
    );
    expect(base64UrlEncode(ikm)).toBe(RFC.ikm);

    const salt = base64UrlDecodeToBytes(RFC.salt);
    const cek = await hkdf(
      ikm,
      salt,
      concat(new TextEncoder().encode("Content-Encoding: aes128gcm"), new Uint8Array([0x00])),
      16,
    );
    expect(base64UrlEncode(cek)).toBe(RFC.cek);

    const nonce = await hkdf(
      ikm,
      salt,
      concat(new TextEncoder().encode("Content-Encoding: nonce"), new Uint8Array([0x00])),
      12,
    );
    expect(base64UrlEncode(nonce)).toBe(RFC.nonce);
  });

  it("supera el round-trip con la implementación de referencia (vector RFC)", async () => {
    const record = await encryptPayloadWithKeys(
      RFC.plaintext,
      RFC.ua_public,
      RFC.auth_secret,
      base64UrlDecodeToBytes(RFC.salt),
      await fixedServerKeyPair(),
    );
    const decrypted = decryptWithReference(
      record,
      base64UrlDecodeToBytes(RFC.ua_private),
      RFC.auth_secret,
    );
    expect(decrypted.toString("utf8")).toBe(RFC.plaintext);
  });

  it.each([
    ["texto simple", "Hola, mundo"],
    ["unicode", "Notificación 🚀 — 你好, ñandú, emoji 👩‍💻"],
    ["vacío", ""],
    [
      "json real",
      JSON.stringify({ title: "Nuevo ticket", body: "Folio TK-001", data: { id: "1" } }),
    ],
  ])("round-trip con claves aleatorias: %s", async (_nombre, payload) => {
    const ua = await generateUserAgentKeys();
    const authSecret = randomAuthSecret();
    const record = await encryptPayload(payload, ua.p256dh, authSecret);
    const decrypted = decryptWithReference(record, ua.privateRaw, authSecret);
    expect(decrypted.toString("utf8")).toBe(payload);
  });

  it("acepta exactamente 3993 octetos de texto plano y rechaza 3994", async () => {
    const ua = await generateUserAgentKeys();
    const authSecret = randomAuthSecret();

    const maxRecord = await encryptPayload("a".repeat(3993), ua.p256dh, authSecret);
    expect(maxRecord.length).toBe(4096); // 86 de cabecera + 3993 + 1 + 16

    await expect(encryptPayload("a".repeat(3994), ua.p256dh, authSecret)).rejects.toThrow(
      /demasiado grande/,
    );
    // 1997 caracteres "é" = 3994 octetos en UTF-8
    await expect(encryptPayload("é".repeat(1997), ua.p256dh, authSecret)).rejects.toThrow(
      /demasiado grande/,
    );
  });

  it("rechaza ciphertext o etiqueta de autenticación alterados", async () => {
    const record = await encryptPayloadWithKeys(
      RFC.plaintext,
      RFC.ua_public,
      RFC.auth_secret,
      base64UrlDecodeToBytes(RFC.salt),
      await fixedServerKeyPair(),
    );
    const uaPrivate = base64UrlDecodeToBytes(RFC.ua_private);

    const tamperedTag = Uint8Array.from(record);
    tamperedTag[tamperedTag.length - 1] ^= 0x01;
    expect(() => decryptWithReference(tamperedTag, uaPrivate, RFC.auth_secret)).toThrow();

    const tamperedBody = Uint8Array.from(record);
    tamperedBody[100] ^= 0x01;
    expect(() => decryptWithReference(tamperedBody, uaPrivate, RFC.auth_secret)).toThrow();
  });

  it("produce la cabecera aes128gcm con longitud, salt, rs y keyid correctos", async () => {
    const record = await encryptPayloadWithKeys(
      RFC.plaintext,
      RFC.ua_public,
      RFC.auth_secret,
      base64UrlDecodeToBytes(RFC.salt),
      await fixedServerKeyPair(),
    );
    const view = new DataView(record.buffer, record.byteOffset, record.byteLength);

    expect([...record.subarray(0, 16)]).toEqual([...base64UrlDecodeToBytes(RFC.salt)]);
    expect(view.getUint32(16, false)).toBe(4096);
    expect(record[20]).toBe(65);
    expect(base64UrlEncode(record.subarray(21, 86))).toBe(RFC.as_public);
    const plaintextBytes = new TextEncoder().encode(RFC.plaintext);
    expect(record.length).toBe(86 + plaintextBytes.length + 1 + 16);
  });

  it("rechaza entradas inválidas con errores explícitos", async () => {
    const ua = await generateUserAgentKeys();
    const authSecret = randomAuthSecret();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const pair = await fixedServerKeyPair();

    await expect(
      encryptPayloadWithKeys("x", base64UrlEncode(new Uint8Array(64)), authSecret, salt, pair),
    ).rejects.toThrow(/p256dh inválido/);

    await expect(
      encryptPayloadWithKeys("x", ua.p256dh, base64UrlEncode(new Uint8Array(15)), salt, pair),
    ).rejects.toThrow(/auth inválido/);

    await expect(
      encryptPayloadWithKeys("x", ua.p256dh, authSecret, new Uint8Array(15), pair),
    ).rejects.toThrow(/salt inválido/);
  });

  it("usa un salt y una clave efímera distintos en cada envío", async () => {
    const ua = await generateUserAgentKeys();
    const authSecret = randomAuthSecret();
    const a = await encryptPayload("mismo texto", ua.p256dh, authSecret);
    const b = await encryptPayload("mismo texto", ua.p256dh, authSecret);
    expect(base64UrlEncode(a.subarray(0, 16))).not.toBe(base64UrlEncode(b.subarray(0, 16)));
    expect(base64UrlEncode(a.subarray(21, 86))).not.toBe(base64UrlEncode(b.subarray(21, 86)));
  });
});

describe("crypto.ts — VAPID (RFC 8292)", () => {
  it("emite un JWT ES256 verificable con firma raw P1363", async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
    const pkcs8Base64 = Buffer.from(pkcs8).toString("base64");
    const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
    const verifyKey = await crypto.subtle.importKey(
      "jwk",
      publicJwk,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );

    const subject = "mailto:pruebas@example.com";
    const jwt = await createVapidJwt("https://fcm.googleapis.com", subject, pkcs8Base64);
    const [headerB64, payloadB64, signatureB64] = jwt.split(".");
    expect(signatureB64).toBeTruthy();

    const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8"));
    expect(header).toEqual({ alg: "ES256", typ: "JWT" });

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    expect(payload.aud).toBe("https://fcm.googleapis.com");
    expect(payload.sub).toBe(subject);
    expect(payload.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));

    const signature = base64UrlDecodeToBytes(signatureB64);
    expect(signature.length).toBe(64); // raw r||s, no DER (FCM rechaza DER)

    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      verifyKey,
      signature,
      new TextEncoder().encode(`${headerB64}.${payloadB64}`),
    );
    expect(valid).toBe(true);
  });

  it("deriva la clave pública VAPID desde la privada PKCS#8", async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
    const expected = base64UrlEncode(
      new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)),
    );
    await expect(derivePublicKeyFromPkcs8(Buffer.from(pkcs8).toString("base64"))).resolves.toBe(
      expected,
    );
  });

  // Producción tenía el secreto en otro formato: el envío real devolvía
  // "Failed to derive public key". Se aceptan los tres formatos habituales.
  describe("normalizeVapidPrivateKey: formatos aceptados", () => {
    const generar = async () => {
      const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
        "sign",
        "verify",
      ]);
      const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
      const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
      const corto = base64UrlDecodeToBytes(jwk.d as string);
      // WebCrypto puede omitir ceros a la izquierda: se normaliza a 32 bytes.
      const scalar = new Uint8Array(32);
      scalar.set(corto, 32 - corto.length);
      const publicKeyB64 = base64UrlEncode(
        new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)),
      );
      return { pair, pkcs8, scalar, publicKeyB64 };
    };

    it("acepta el escalar crudo de 32 bytes (web-push)", async () => {
      const { pair, scalar, publicKeyB64 } = await generar();
      const raw = Buffer.from(scalar).toString("base64url");

      const { format } = normalizeVapidPrivateKey(raw);
      expect(format).toBe("raw-32");
      await expect(derivePublicKeyFromPkcs8(raw)).resolves.toBe(publicKeyB64);

      const jwt = await createVapidJwt("https://fcm.googleapis.com", "mailto:a@b.c", raw);
      const [, , signatureB64] = jwt.split(".");
      const valid = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pair.publicKey,
        base64UrlDecodeToBytes(signatureB64),
        new TextEncoder().encode(jwt.split(".").slice(0, 2).join(".")),
      );
      expect(valid).toBe(true);
    });

    it("acepta SEC1 «EC PRIVATE KEY» (openssl)", async () => {
      const { scalar, publicKeyB64 } = await generar();
      const sec1 = new Uint8Array([0x30, 0x25, 0x02, 0x01, 0x01, 0x04, 0x20, ...scalar]);
      const b64 = Buffer.from(sec1).toString("base64");

      const { format } = normalizeVapidPrivateKey(b64);
      expect(format).toBe("sec1");
      await expect(derivePublicKeyFromPkcs8(b64)).resolves.toBe(publicKeyB64);
    });

    it("acepta PEM con cabeceras", async () => {
      const { pkcs8, publicKeyB64 } = await generar();
      const b64 = Buffer.from(pkcs8).toString("base64");
      const lineas = b64.match(/.{1,64}/g)?.join("\n") ?? b64;
      const pem = `-----BEGIN PRIVATE KEY-----\n${lineas}\n-----END PRIVATE KEY-----`;

      const { format } = normalizeVapidPrivateKey(pem);
      expect(format).toBe("pem");
      await expect(derivePublicKeyFromPkcs8(pem)).resolves.toBe(publicKeyB64);
    });

    it("rechaza una clave vacía", () => {
      expect(() => normalizeVapidPrivateKey("   ")).toThrow(/vacía/);
    });

    // Deno (ring) rechaza al firmar los PKCS#8 sin la clave pública embebida
    // («InvalidEncoding» en producción). Se comprueba que el PKCS#8 v2 que se
    // reconstruye incluye el bloque [1] publicKey y es importable.
    it("reconstruye el PKCS#8 v2 con la clave pública embebida", async () => {
      const { scalar, publicKeyB64 } = await generar();
      const point = base64UrlDecodeToBytes(publicKeyB64);
      const der = pkcs8WithPublicKey(scalar, point);

      expect(Buffer.from(der).includes(Buffer.from([0xa1, 0x44, 0x03, 0x42, 0x00]))).toBe(true);

      const key = await crypto.subtle.importKey(
        "pkcs8",
        der,
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign"],
      );
      const jwk = await crypto.subtle.exportKey("jwk", key);
      expect(`04${jwk.x}${jwk.y}`.length).toBeGreaterThan(0);
      expect(base64UrlDecodeToBytes(publicKeyB64).length).toBe(65);
    });
  });
});

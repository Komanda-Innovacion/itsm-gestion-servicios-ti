const MAX_TIMESTAMP_AGE_SECONDS = 300;

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function encodeBase64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

/**
 * Verifica el formato Svix utilizado por Resend sin registrar el cuerpo ni
 * exponer el secret. El cuerpo debe ser el texto crudo del Request.
 */
export async function verifyResendWebhookSignature(
  payload: string,
  headers: Headers,
  webhookSecret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  const id = headers.get("svix-id");
  const timestamp = headers.get("svix-timestamp");
  const signatureHeader = headers.get("svix-signature");
  if (!id || !timestamp || !signatureHeader || !webhookSecret) return false;

  const timestampNumber = Number(timestamp);
  if (!Number.isInteger(timestampNumber)) return false;
  if (Math.abs(nowSeconds - timestampNumber) > MAX_TIMESTAMP_AGE_SECONDS) return false;

  const encodedSecret = webhookSecret.startsWith("whsec_")
    ? webhookSecret.slice("whsec_".length)
    : webhookSecret;
  let secretBytes: Uint8Array;
  try {
    secretBytes = decodeBase64(encodedSecret);
  } catch {
    return false;
  }
  if (secretBytes.length === 0) return false;

  const secretCopy = new Uint8Array(secretBytes.byteLength);
  secretCopy.set(secretBytes);
  const key = await crypto.subtle.importKey(
    "raw",
    secretCopy.buffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = encodeBase64(await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${payload}`),
  ));

  return signatureHeader.split(/\s+/).some((entry) => {
    const [version, received] = entry.split(",", 2);
    if (version !== "v1" || !received) return false;
    return equalBytes(
      new TextEncoder().encode(received),
      new TextEncoder().encode(expected),
    );
  });
}

import { describe, expect, it } from "vite-plus/test";
import { verifyResendWebhookSignature } from "../supabase/functions/_shared/resend-webhook";

async function signature(secret: string, id: string, timestamp: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(secret.slice("whsec_".length)), (character) => character.charCodeAt(0)),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${payload}`),
  );
  return `v1,${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}

describe("firma de webhook Resend/Svix", () => {
  it("acepta una firma válida y rechaza un cuerpo alterado", async () => {
    const payload = JSON.stringify({ type: "email.received", data: { email_id: "test" } });
    const secret = `whsec_${btoa("secreto-de-prueba")}`;
    const id = "msg_test";
    const timestamp = "1800000000";
    const headers = new Headers({
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": await signature(secret, id, timestamp, payload),
    });

    await expect(verifyResendWebhookSignature(payload, headers, secret, 1800000000)).resolves.toBe(true);
    await expect(verifyResendWebhookSignature(`${payload}x`, headers, secret, 1800000000)).resolves.toBe(false);
  });

  it("rechaza headers ausentes, secret ausente y replay fuera de ventana", async () => {
    const headers = new Headers();
    await expect(verifyResendWebhookSignature("{}", headers, "secret", 1800000000)).resolves.toBe(false);

    const secret = `whsec_${btoa("secreto-de-prueba")}`;
    const id = "msg_test";
    const timestamp = "1799999000";
    const payload = "{}";
    const signedHeaders = new Headers({
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": await signature(secret, id, timestamp, payload),
    });
    await expect(verifyResendWebhookSignature(payload, signedHeaders, secret, 1800000000)).resolves.toBe(false);
  });
});

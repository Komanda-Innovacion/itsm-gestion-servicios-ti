/**
 * Tests unitarios para vaultCryptoService (cifrado E2E de la bóveda).
 */
import { describe, it, expect } from "vite-plus/test";
import {
  blindIndex,
  decryptField,
  deriveKEK,
  encryptField,
  generateDEK,
  generatePassword,
  generateSaltB64,
  totpCode,
  unwrapDEK,
  wrapDEK,
} from "@/services/vaultCryptoService";

describe("vaultCryptoService", () => {
  it("cifra y descifra un campo con la DEK (roundtrip)", async () => {
    const dek = await generateDEK();
    const blob = await encryptField(dek, "SúperSecreto123!");
    expect(blob).not.toContain("SúperSecreto");
    expect(await decryptField(dek, blob)).toBe("SúperSecreto123!");
  });

  it("usa un IV distinto en cada cifrado", async () => {
    const dek = await generateDEK();
    const a = await encryptField(dek, "mismo texto");
    const b = await encryptField(dek, "mismo texto");
    expect(a).not.toBe(b);
  });

  it("envuelve y desenvuelve la DEK con la KEK derivada", async () => {
    const dek = await generateDEK();
    const salt = generateSaltB64();
    const kek = await deriveKEK("contraseña-maestra-de-prueba-123", salt);
    const wrapped = await wrapDEK(dek, kek);
    const restored = await unwrapDEK(wrapped, kek);
    const blob = await encryptField(restored, "hola");
    expect(await decryptField(dek, blob)).toBe("hola");
  });

  it("falla al desenvolver con contraseña maestra incorrecta", async () => {
    const dek = await generateDEK();
    const salt = generateSaltB64();
    const kek = await deriveKEK("correcta-correcta-correcta-123", salt);
    const wrapped = await wrapDEK(dek, kek);
    const wrongKek = await deriveKEK("incorrecta-incorrecta-xxxx-456", salt);
    await expect(unwrapDEK(wrapped, wrongKek)).rejects.toThrow();
  });

  it("genera blind index determinista y sensible al texto", async () => {
    const dek = await generateDEK();
    const a = await blindIndex(dek, "Firewall Matriz");
    const b = await blindIndex(dek, "firewall matriz");
    const c = await blindIndex(dek, "Otro equipo");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toHaveLength(32);
  });

  it("genera contraseñas de la longitud pedida", () => {
    const pwd = generatePassword({ length: 24 });
    expect(pwd).toHaveLength(24);
    const noSymbols = generatePassword({ length: 16, symbols: false });
    expect(noSymbols).toHaveLength(16);
    expect(noSymbols).not.toMatch(/[!@#$%^&*()\-_=+[\]{};:,.<>?]/);
  });

  it("genera TOTP correcto (vector RFC 6238, T=59)", async () => {
    // Secreto ASCII "12345678901234567890" en Base32, SHA-1, T=59s → 94287082 (8 dígitos).
    const code = await totpCode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59_000);
    expect(code).toBe("287082");
    expect(code).toMatch(/^\d{6}$/);
  });
});

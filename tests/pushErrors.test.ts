/**
 * Pruebas de la traducción de errores de suscripción push.
 *
 * Caso real que las motiva (Brave, Chrome 156 / Windows):
 *   AbortError · "Registration failed - push service error"
 * El usuario veía un mensaje en inglés y el botón quedaba apagado sin pista.
 */
import { describe, it, expect } from "vite-plus/test";
import { describePushError, matchesVapidKey } from "@/utils/pushErrors";

function abortError(message: string): Error {
  const error = new Error(message);
  error.name = "AbortError";
  return error;
}

const CLAVE =
  "BL1MYZtFgFKLasxlHMyyMpNkSleu0dgwQsqomTJz_7sUVyBgFjxfV92tGJLVMEpFOckLX9qY8mRQ7KeFX2jCRWA";

describe("describePushError", () => {
  it("explica el caso de Brave sin servicios de Google", () => {
    const info = describePushError(abortError("Registration failed - push service error"), {
      isBrave: true,
    });

    expect(info.message).toMatch(/Brave/);
    expect(info.hint).toMatch(/brave:\/\/settings\/privacy/);
    expect(info.hint).toMatch(/mensajería push/);
  });

  it("no menciona Brave cuando el navegador no lo es", () => {
    const info = describePushError(abortError("Registration failed - push service error"), {
      isBrave: false,
    });

    expect(info.message).not.toMatch(/Brave/);
    expect(info.hint).toMatch(/servicios de notificaciones/i);
  });

  it("traduce un permiso bloqueado", () => {
    const error = new Error("Permission denied");
    error.name = "NotAllowedError";
    const info = describePushError(error);

    expect(info.message).toMatch(/bloqueó el permiso/i);
    expect(info.hint).toMatch(/habilita las notificaciones/i);
  });

  it("traduce una clave VAPID inválida", () => {
    const error = new Error("The provided applicationServerKey is not valid");
    error.name = "InvalidAccessError";
    const info = describePushError(error);

    expect(info.message).toMatch(/clave de notificaciones no es válida/i);
  });

  it("exige HTTPS cuando el navegador lo reporta", () => {
    const error = new Error("Only secure origins are allowed");
    error.name = "SecurityError";

    expect(describePushError(error).message).toMatch(/HTTPS/);
  });

  it("conserva el detalle desconocido para poder diagnosticar", () => {
    const info = describePushError(new Error("algo raro del navegador"));

    expect(info.message).toMatch(/No se pudieron activar/);
    expect(info.hint).toContain("algo raro del navegador");
  });

  it("no falla con valores que no son Error", () => {
    expect(describePushError(null).message).toMatch(/No se pudieron activar/);
    expect(describePushError("texto suelto").hint).toContain("texto suelto");
    expect(describePushError(undefined).hint).toBeUndefined();
  });
});

describe("matchesVapidKey", () => {
  const bytes = (b64url: string) => {
    const padding = "=".repeat((4 - (b64url.length % 4)) % 4);
    const raw = atob((b64url + padding).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  };

  it("reconoce la misma clave", () => {
    const key = bytes(CLAVE);
    expect(matchesVapidKey(key.buffer as ArrayBuffer, CLAVE)).toBe(true);
  });

  it("detecta una clave distinta (suscripción que el proveedor rechazará con 403)", () => {
    const otra = bytes(CLAVE);
    otra[10] = otra[10] ^ 0xff;
    expect(matchesVapidKey(otra.buffer as ArrayBuffer, CLAVE)).toBe(false);
  });

  it("trata como no coincidente la ausencia de clave", () => {
    expect(matchesVapidKey(null, CLAVE)).toBe(false);
    expect(matchesVapidKey(undefined, CLAVE)).toBe(false);
  });

  it("trata como no coincidente una longitud diferente", () => {
    expect(matchesVapidKey(new Uint8Array(10).buffer, CLAVE)).toBe(false);
  });
});

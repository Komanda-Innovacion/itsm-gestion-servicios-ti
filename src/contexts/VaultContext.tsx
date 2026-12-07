/**
 * VaultContext — Estado de desbloqueo de la bóveda.
 * La DEK vive SOLO en memoria (useState). Jamás se persiste.
 * Bloqueo automático a los 10 minutos de inactividad + límite de intentos.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAuth } from "./AuthContext";
import {
  VAULT_PBKDF2_ITERATIONS,
  deriveKEK,
  generateDEK,
  generateSaltB64,
  unwrapDEK,
  wrapDEK,
} from "@/services/vaultCryptoService";
import {
  deleteInvite,
  getMyEnvelope,
  getMyInvite,
  getOrCreateVault,
  listEnvelopes,
  saveMyEnvelope,
} from "@/services/passwordVaultService";
import type { PasswordVault, VaultInvite } from "@/types/vault";

const AUTO_LOCK_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

export type VaultStatus = "loading" | "locked" | "unlocked" | "setup" | "invite";

interface VaultContextValue {
  status: VaultStatus;
  vault: PasswordVault | null;
  invite: VaultInvite | null;
  /** DEK en memoria; null cuando está bloqueada. */
  dek: CryptoKey | null;
  failedAttempts: number;
  lockedOutUntil: number | null;
  unlock: (masterPassword: string) => Promise<void>;
  lock: () => void;
  setupVault: (masterPassword: string) => Promise<void>;
  acceptInvite: (inviteCode: string, masterPassword: string) => Promise<void>;
  refresh: () => Promise<void>;
  /** Llamar cuando ocurra un fallo adicional (p. ej. blob corrupto). */
  noteFailure: () => boolean;
}

const VaultContext = createContext<VaultContextValue | undefined>(undefined);

function randomInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export const VaultProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, isAdmin } = useAuth();
  const [status, setStatus] = useState<VaultStatus>("loading");
  const [vault, setVault] = useState<PasswordVault | null>(null);
  const [invite, setInvite] = useState<VaultInvite | null>(null);
  const [dek, setDek] = useState<CryptoKey | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedOutUntil, setLockedOutUntil] = useState<number | null>(null);
  const lockTimer = useRef<number | null>(null);
  const attemptsRef = useRef(0);

  const clearTimer = () => {
    if (lockTimer.current !== null) {
      window.clearTimeout(lockTimer.current);
      lockTimer.current = null;
    }
  };

  const lock = useCallback(() => {
    clearTimer();
    setDek(null);
    setStatus((s) => (s === "unlocked" ? "locked" : s));
  }, []);

  const armAutoLock = useCallback(() => {
    clearTimer();
    lockTimer.current = window.setTimeout(() => lock(), AUTO_LOCK_MS);
  }, [lock]);

  const refresh = useCallback(async () => {
    if (!user || !isAdmin) {
      setStatus("loading");
      setVault(null);
      setInvite(null);
      return;
    }
    try {
      const v = await getOrCreateVault(user.id);
      setVault(v);
      const [envelope, inv] = await Promise.all([
        getMyEnvelope(v.id, user.id),
        getMyInvite(v.id, user.id),
      ]);
      // Limpiar invitación caducada que el RLS ya no devuelve: no-op.
      if (envelope) {
        setInvite(null);
        setStatus((s) => (s === "unlocked" ? "unlocked" : "locked"));
      } else if (inv) {
        setInvite(inv);
        setStatus("invite");
      } else {
        // Sin sobre: si nadie tiene acceso es el setup inicial; si no, requiere invitación.
        const all = await listEnvelopes(v.id);
        setStatus(all.length === 0 ? "setup" : "locked");
      }
    } catch {
      setStatus("locked");
    }
  }, [user, isAdmin]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => clearTimer, []);

  // Reiniciar el temporizador con la actividad del usuario.
  useEffect(() => {
    if (status !== "unlocked") return;
    const onActivity = () => armAutoLock();
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    armAutoLock();
    return () => {
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      clearTimer();
    };
  }, [status, armAutoLock]);

  /** Registra un fallo; devuelve true si se activó bloqueo temporal. */
  const noteFailure = useCallback((): boolean => {
    attemptsRef.current += 1;
    setFailedAttempts(attemptsRef.current);
    if (attemptsRef.current >= MAX_ATTEMPTS) {
      attemptsRef.current = 0;
      setFailedAttempts(0);
      setLockedOutUntil(Date.now() + LOCKOUT_MS);
      return true;
    }
    return false;
  }, []);

  const assertNotLockedOut = () => {
    if (lockedOutUntil && Date.now() < lockedOutUntil) {
      const mins = Math.ceil((lockedOutUntil - Date.now()) / 60000);
      throw new Error(`Demasiados intentos. Intenta de nuevo en ${mins} min.`);
    }
  };

  const unlock = useCallback(
    async (masterPassword: string) => {
      assertNotLockedOut();
      if (!vault || !user) throw new Error("La bóveda no está lista.");
      const envelope = await getMyEnvelope(vault.id, user.id);
      if (!envelope)
        throw new Error("No tienes acceso a la bóveda. Pide una invitación a otro administrador.");
      try {
        const kek = await deriveKEK(masterPassword, envelope.salt, envelope.iterations);
        const key = await unwrapDEK(envelope.wrapped_dek, kek);
        setDek(key);
        setStatus("unlocked");
        armAutoLock();
      } catch {
        noteFailure();
        throw new Error("Contraseña maestra incorrecta.");
      }
    },
    [vault, user, armAutoLock, noteFailure, lockedOutUntil],
  );

  const setupVault = useCallback(
    async (masterPassword: string) => {
      if (!vault || !user) throw new Error("La bóveda no está lista.");
      const key = await generateDEK();
      const salt = generateSaltB64();
      const kek = await deriveKEK(masterPassword, salt, VAULT_PBKDF2_ITERATIONS);
      const wrapped = await wrapDEK(key, kek);
      await saveMyEnvelope({
        vault_id: vault.id,
        user_id: user.id,
        wrapped_dek: wrapped,
        salt,
        iterations: VAULT_PBKDF2_ITERATIONS,
        algo: "PBKDF2-SHA256/AES-KW-256/AES-GCM-256",
      });
      setDek(key);
      setStatus("unlocked");
      armAutoLock();
    },
    [vault, user, armAutoLock],
  );

  const acceptInvite = useCallback(
    async (inviteCode: string, masterPassword: string) => {
      if (!vault || !user || !invite) throw new Error("No hay invitación vigente.");
      try {
        // 1) Desenvolver con el código de un solo uso.
        const inviteKek = await deriveKEK(inviteCode.trim(), invite.salt, invite.iterations);
        const key = await unwrapDEK(invite.wrapped_dek, inviteKek);
        // 2) Re-envolver con la master password propia.
        const salt = generateSaltB64();
        const kek = await deriveKEK(masterPassword, salt, VAULT_PBKDF2_ITERATIONS);
        const wrapped = await wrapDEK(key, kek);
        await saveMyEnvelope({
          vault_id: vault.id,
          user_id: user.id,
          wrapped_dek: wrapped,
          salt,
          iterations: VAULT_PBKDF2_ITERATIONS,
          algo: "PBKDF2-SHA256/AES-KW-256/AES-GCM-256",
        });
        await deleteInvite(invite.id);
        setInvite(null);
        setDek(key);
        setStatus("unlocked");
        armAutoLock();
      } catch (e) {
        if (e instanceof Error && e.message === "No hay invitación vigente.") throw e;
        noteFailure();
        throw new Error("Código de invitación inválido o caducado.");
      }
    },
    [vault, user, invite, armAutoLock, noteFailure],
  );

  const value = useMemo<VaultContextValue>(
    () => ({
      status,
      vault,
      invite,
      dek,
      failedAttempts,
      lockedOutUntil,
      unlock,
      lock,
      setupVault,
      acceptInvite,
      refresh,
      noteFailure,
    }),
    [
      status,
      vault,
      invite,
      dek,
      failedAttempts,
      lockedOutUntil,
      unlock,
      lock,
      setupVault,
      acceptInvite,
      refresh,
      noteFailure,
    ],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
};

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error("useVault debe usarse dentro de un VaultProvider.");
  return ctx;
}

/** Genera un código de invitación (el admin que invita lo entrega fuera del sistema). */
export function createInviteCode(): string {
  return randomInviteCode();
}

import { supabase } from "@/integrations/supabase/client";

// Session token interface
interface SessionToken {
  userId: string;
  role: string;
  issuedAt: number;
  expiresAt: number;
  sessionId: string;
}

// Constants for session management
const SESSION_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 days

export class SessionSecurityService {
  private static readonly SESSION_KEY = "secure_session_token";

  /**
   * Generate a new session token
   */
  static async generateSessionToken(userId: string, role: string): Promise<string> {
    const now = Date.now();
    const sessionToken: SessionToken = {
      userId,
      role,
      issuedAt: now,
      expiresAt: now + SESSION_DURATION,
      sessionId: crypto.randomUUID(),
    };

    // Store in localStorage so the session survives mobile app switching
    const encryptedToken = await this.encryptToken(sessionToken);
    localStorage.setItem(this.SESSION_KEY, encryptedToken);

    // Also store in a secure cookie for server-side validation
    await this.setSecureCookie(sessionToken);

    return encryptedToken;
  }

  /**
   * Validate current session
   */
  static async validateSession(): Promise<{ valid: boolean; userId?: string; role?: string }> {
    try {
      const encryptedToken = localStorage.getItem(this.SESSION_KEY);
      if (!encryptedToken) {
        return { valid: false };
      }

      const sessionToken = await this.decryptToken(encryptedToken);
      const now = Date.now();

      // Check expiration
      if (sessionToken.expiresAt < now) {
        await this.clearSession();
        return { valid: false };
      }

      // Validate against server and get the user's current role
      const currentRole = await this.fetchCurrentRole(sessionToken.userId);
      if (currentRole === null) {
        await this.clearSession();
        return { valid: false };
      }

      // Self-heal role changes (e.g. admin -> tecnico): regenerate the token
      // with the current role so the user is not locked out. RLS uses the DB
      // role as source of truth, so authorization is still enforced server-side.
      if (currentRole !== sessionToken.role) {
        await this.generateSessionToken(sessionToken.userId, currentRole);
        return {
          valid: true,
          userId: sessionToken.userId,
          role: currentRole,
        };
      }

      return {
        valid: true,
        userId: sessionToken.userId,
        role: sessionToken.role,
      };
    } catch (error) {
      await this.clearSession();
      return { valid: false };
    }
  }

  /**
   * Clear all session data
   */
  static async clearSession(): Promise<void> {
    localStorage.removeItem(this.SESSION_KEY);
    await this.clearSecureCookie();
  }

  /**
   * Extend session expiration
   */
  static async extendSession(): Promise<boolean> {
    try {
      const encryptedToken = localStorage.getItem(this.SESSION_KEY);
      if (!encryptedToken) return false;

      const sessionToken = await this.decryptToken(encryptedToken);
      sessionToken.expiresAt = Date.now() + SESSION_DURATION;

      const newEncryptedToken = await this.encryptToken(sessionToken);
      localStorage.setItem(this.SESSION_KEY, newEncryptedToken);

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Derive a 256-bit AES key from a passphrase (SHA-256)
   */
  private static async getAesKey(usages: KeyUsage[]): Promise<CryptoKey> {
    const encoder = new TextEncoder();
    const passphrase = encoder.encode("techpulse-secure-session-key");
    const hash = await crypto.subtle.digest("SHA-256", passphrase);
    return crypto.subtle.importKey("raw", hash, "AES-GCM", false, usages);
  }

  /**
   * Encrypt session token
   */
  private static async encryptToken(token: SessionToken): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(JSON.stringify(token));

    // Use Web Crypto API for encryption (simplified for demo)
    // In production, use a proper encryption key from environment
    const key = await this.getAesKey(["encrypt"]);

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);

    // Combine IV and encrypted data
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);

    return btoa(String.fromCharCode(...combined));
  }

  /**
   * Decrypt session token
   */
  private static async decryptToken(encryptedToken: string): Promise<SessionToken> {
    const combined = new Uint8Array(
      atob(encryptedToken)
        .split("")
        .map((c) => c.charCodeAt(0)),
    );
    const iv = combined.slice(0, 12);
    const encrypted = combined.slice(12);

    const key = await this.getAesKey(["decrypt"]);

    const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, encrypted);

    const decoder = new TextDecoder();
    return JSON.parse(decoder.decode(decrypted));
  }

  /**
   * Set secure HTTP-only cookie for server validation
   */
  private static async setSecureCookie(sessionToken: SessionToken): Promise<void> {
    // In a real implementation, this would be done server-side
    // Placeholder persisted in localStorage for client-side checks
    const cookieData = {
      sessionId: sessionToken.sessionId,
      userId: sessionToken.userId,
      expiresAt: sessionToken.expiresAt,
    };

    localStorage.setItem("session_cookie", JSON.stringify(cookieData));
  }

  /**
   * Clear secure cookie
   */
  private static async clearSecureCookie(): Promise<void> {
    localStorage.removeItem("session_cookie");
  }

  /**
   * Fetch the current role for a user from the server
   */
  private static async fetchCurrentRole(userId: string): Promise<string | null> {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .single();

      if (error || !data) return null;

      return data.role;
    } catch (error) {
      return null;
    }
  }
}

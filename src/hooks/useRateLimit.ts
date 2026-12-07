import { useState, useCallback } from "react";

const MAX_ATTEMPTS = 5;
const LOCKOUT_DURATION = 15 * 60 * 1000; // 15 minutes

interface RateLimitState {
  attempts: number;
  isLocked: boolean;
  remainingTime: number;
}

export const useRateLimit = (key: string) => {
  const [state, setState] = useState<RateLimitState>(() => {
    const stored = localStorage.getItem(`rate_limit_${key}`);
    if (stored) {
      try {
        const data = JSON.parse(stored);
        const now = Date.now();

        if (data.lockedUntil && now < data.lockedUntil) {
          return {
            attempts: data.attempts || 0,
            isLocked: true,
            remainingTime: Math.ceil((data.lockedUntil - now) / 1000),
          };
        }
      } catch (error) {
        console.warn("Failed to parse stored rate limit data, resetting:", error);
        localStorage.removeItem(`rate_limit_${key}`);
      }
    }

    return {
      attempts: 0,
      isLocked: false,
      remainingTime: 0,
    };
  });

  const checkRateLimit = useCallback((): { allowed: boolean; error?: string } => {
    const now = Date.now();
    const stored = localStorage.getItem(`rate_limit_${key}`);

    if (stored) {
      try {
        const data = JSON.parse(stored);

        if (data.lockedUntil && now < data.lockedUntil) {
          const remaining = Math.ceil((data.lockedUntil - now) / 1000);
          setState((prev) => ({ ...prev, remainingTime: remaining, isLocked: true }));
          return {
            allowed: false,
            error: `Demasiados intentos. Espera ${Math.floor(remaining / 60)}:${(remaining % 60).toString().padStart(2, "0")}`,
          };
        }
      } catch (error) {
        console.warn("Failed to check rate limit data, resetting:", error);
        localStorage.removeItem(`rate_limit_${key}`);
      }
    }

    return { allowed: true };
  }, [key]);

  const recordFailure = useCallback(() => {
    const now = Date.now();
    const stored = localStorage.getItem(`rate_limit_${key}`);
    const data = stored ? JSON.parse(stored) : { attempts: 0, lockedUntil: null };

    data.attempts = (data.attempts || 0) + 1;

    if (data.attempts >= MAX_ATTEMPTS) {
      data.lockedUntil = now + LOCKOUT_DURATION;
    }

    localStorage.setItem(`rate_limit_${key}`, JSON.stringify(data));

    const isLocked = data.attempts >= MAX_ATTEMPTS;
    const remainingTime = data.lockedUntil ? Math.ceil((data.lockedUntil - now) / 1000) : 0;

    setState({
      attempts: data.attempts,
      isLocked,
      remainingTime,
    });

    return isLocked;
  }, [key]);

  const recordSuccess = useCallback(() => {
    localStorage.removeItem(`rate_limit_${key}`);
    setState({
      attempts: 0,
      isLocked: false,
      remainingTime: 0,
    });
  }, [key]);

  const reset = useCallback(() => {
    localStorage.removeItem(`rate_limit_${key}`);
    setState({
      attempts: 0,
      isLocked: false,
      remainingTime: 0,
    });
  }, [key]);

  return {
    ...state,
    checkRateLimit,
    recordFailure,
    recordSuccess,
    reset,
    maxAttempts: MAX_ATTEMPTS,
  };
};

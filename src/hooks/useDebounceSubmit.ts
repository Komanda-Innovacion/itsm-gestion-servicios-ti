import { useState, useRef, useCallback } from "react";

interface UseDebounceSubmitOptions {
  delay?: number;
}

interface UseDebounceSubmitReturn {
  isSubmitting: boolean;
  submit: (fn: () => Promise<void>) => Promise<void>;
  reset: () => void;
}

export function useDebounceSubmit(options: UseDebounceSubmitOptions = {}): UseDebounceSubmitReturn {
  const { delay = 1000 } = options;
  const [isSubmitting, setIsSubmitting] = useState(false);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastSubmitTimeRef = useRef<number>(0);

  const submit = useCallback(
    async (fn: () => Promise<void>) => {
      const now = Date.now();

      if (isSubmitting) {
        return;
      }

      if (now - lastSubmitTimeRef.current < delay) {
        return;
      }

      setIsSubmitting(true);
      lastSubmitTimeRef.current = now;

      try {
        await fn();
      } finally {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = setTimeout(() => {
          setIsSubmitting(false);
        }, delay);
      }
    },
    [isSubmitting, delay],
  );

  const reset = useCallback(() => {
    setIsSubmitting(false);
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
  }, []);

  return {
    isSubmitting,
    submit,
    reset,
  };
}

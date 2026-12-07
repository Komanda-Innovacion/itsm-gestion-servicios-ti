import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface QuestionTimerProps {
  /** Duración total en segundos */
  limitSeconds: number;
  /** Se invoca al llegar a 0 */
  onTimeout?: () => void;
  running: boolean;
  className?: string;
}

export const QuestionTimer: React.FC<QuestionTimerProps> = ({
  limitSeconds,
  onTimeout,
  running,
  className,
}) => {
  const [remaining, setRemaining] = useState(limitSeconds);

  useEffect(() => {
    setRemaining(limitSeconds);
  }, [limitSeconds]);

  useEffect(() => {
    if (!running) return;
    const startedAt = Date.now();
    const initial = remaining;

    const interval = setInterval(() => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const next = Math.max(0, Math.ceil(initial - elapsed));
      setRemaining(next);
      if (next <= 0) {
        clearInterval(interval);
        onTimeout?.();
      }
    }, 100);

    return () => clearInterval(interval);
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [running, limitSeconds]);

  const ratio = limitSeconds > 0 ? remaining / limitSeconds : 0;
  const circumference = 2 * Math.PI * 26;
  const dashOffset = circumference * (1 - ratio);
  const danger = remaining <= 5;

  return (
    <div
      className={cn("relative h-16 w-16", className)}
      role="timer"
      aria-label={`${remaining} segundos restantes`}
    >
      <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
        <circle cx="32" cy="32" r="26" fill="none" strokeWidth="6" className="stroke-muted" />
        <circle
          cx="32"
          cy="32"
          r="26"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={cn(
            "transition-[stroke-dashoffset] duration-100 ease-linear",
            danger ? "stroke-red-500" : "stroke-primary",
          )}
        />
      </svg>
      <span
        className={cn(
          "absolute inset-0 flex items-center justify-center text-lg font-bold tabular-nums",
          danger ? "text-red-500" : "text-foreground",
        )}
      >
        {remaining}
      </span>
    </div>
  );
};

/**
 * Botón de copiar con microinteracción (patrón Magic UI).
 *
 * Ejecuta la acción de copia del llamador y cambia el icono de copiar por el
 * de confirmación con una entrada elástica corta (`outBack`). Mantiene el
 * `aria-label` y anuncia el estado con una región `aria-live`.
 */
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

import { Button, type ButtonProps } from "@/components/ui/button";
import { duration, easing } from "@/lib/motion";
import { cn } from "@/lib/utils";

export interface CopyButtonProps extends Omit<ButtonProps, "onClick"> {
  /** Acción que copia el valor. Si lanza error, no se muestra la confirmación. */
  onCopy: () => unknown | Promise<unknown>;
  /** Tiempo que permanece el icono de confirmación (ms). */
  feedbackMs?: number;
  /** Texto visible; si se omite queda como botón de icono. */
  children?: React.ReactNode;
}

export const CopyButton = React.forwardRef<HTMLButtonElement, CopyButtonProps>(
  ({ onCopy, feedbackMs = 1800, className, children, ...props }, ref) => {
    const [copied, setCopied] = React.useState(false);
    const timerRef = React.useRef<number | undefined>(undefined);
    const reduceMotion = useReducedMotion();

    React.useEffect(
      () => () => {
        if (timerRef.current) window.clearTimeout(timerRef.current);
      },
      [],
    );

    const handleClick = async () => {
      try {
        await onCopy();
      } catch {
        toast.error("No se pudo copiar al portapapeles");
        return;
      }
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), feedbackMs);
    };

    const iconTransition = reduceMotion
      ? { duration: 0 }
      : { duration: duration.base / 1000, ease: easing.outBack };

    const isIconOnly = children === undefined || children === null;

    return (
      <Button
        ref={ref}
        type="button"
        {...props}
        className={cn(isIconOnly && "px-0", className)}
        onClick={handleClick}
      >
        <span className="relative inline-flex h-4 w-4 shrink-0 items-center justify-center">
          <AnimatePresence mode="wait" initial={false}>
            {copied ? (
              <motion.span
                key="copiado"
                className="inline-flex"
                initial={{ scale: 0.5, opacity: 0, y: 6 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.5, opacity: 0, y: -6 }}
                transition={iconTransition}
              >
                <Check className="h-4 w-4 text-emerald-500" strokeWidth={2.5} />
              </motion.span>
            ) : (
              <motion.span
                key="copiar"
                className="inline-flex"
                initial={{ scale: 0.7, opacity: 0, y: -4 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.7, opacity: 0, y: 4 }}
                transition={iconTransition}
              >
                <Copy className="h-4 w-4" />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        {children}
        <span className="sr-only" role="status" aria-live="polite">
          {copied ? "Copiado" : ""}
        </span>
      </Button>
    );
  },
);
CopyButton.displayName = "CopyButton";

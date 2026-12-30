/**
 * Switch con pulgar animado por resorte (patrón Animate UI).
 * Mantiene la API de Radix (controlado o no controlado) y respeta
 * `prefers-reduced-motion`.
 */
import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";
import { motion, useReducedMotion } from "framer-motion";

import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, checked, defaultChecked, onCheckedChange, ...props }, ref) => {
  const [internalChecked, setInternalChecked] = React.useState(
    Boolean(checked ?? defaultChecked ?? false),
  );
  const isControlled = checked !== undefined;
  const isChecked = isControlled ? Boolean(checked) : internalChecked;
  const reduceMotion = useReducedMotion();

  return (
    <SwitchPrimitives.Root
      ref={ref}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={(next) => {
        if (!isControlled) setInternalChecked(next);
        onCheckedChange?.(next);
      }}
      className={cn(
        "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-out-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input",
        className,
      )}
      {...props}
    >
      <SwitchPrimitives.Thumb asChild>
        <motion.span
          className="pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0"
          initial={false}
          animate={{ x: isChecked ? 20 : 0 }}
          transition={reduceMotion ? { duration: 0 } : spring.snappy}
          // El dedo se aplasta un instante al pulsar: microfeedback táctil.
          whileTap={{ scaleX: 1.08, scaleY: 0.94 }}
        />
      </SwitchPrimitives.Thumb>
    </SwitchPrimitives.Root>
  );
});
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };

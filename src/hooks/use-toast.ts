import type { ReactNode } from "react";
import { toast as sonner } from "sonner";

export type ToastVariant = "default" | "destructive";

export type ShadcnToast = {
  id?: string;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  variant?: ToastVariant;
};

function showToast(opts: ShadcnToast) {
  const message =
    (typeof opts.title === "string" ? opts.title : (opts.title as any)) ??
    (typeof opts.description === "string" ? (opts.description as any) : "");
  const payload: any = {};
  if (opts.description) payload.description = opts.description as any;

  if (opts.variant === "destructive") {
    return sonner.error(message, payload);
  }
  return sonner(message, payload);
}

export function useToast() {
  return {
    toasts: [] as ShadcnToast[],
    toast: (opts: ShadcnToast) => showToast(opts),
    dismiss: (id?: string) => sonner.dismiss(id),
  };
}

export const toast = (opts: ShadcnToast) => showToast(opts);

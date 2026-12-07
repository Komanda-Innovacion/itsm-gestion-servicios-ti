/**
 * VaultCategoryIcon — Iconografía por categoría de secreto.
 * Un solo sistema de iconos (Lucide), mismo trazo, contenedor 12–16px radius.
 */
import { Braces, CreditCard, KeyRound, Package, Server, StickyNote, Wifi } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VaultCategory } from "@/types/vault";

const CATEGORY_ICON: Record<VaultCategory, typeof KeyRound> = {
  login: KeyRound,
  api_key: Braces,
  servidor: Server,
  wifi: Wifi,
  nota: StickyNote,
  tarjeta: CreditCard,
  otro: Package,
};

const CATEGORY_TINT: Record<VaultCategory, string> = {
  login: "bg-primary/10 text-primary",
  api_key: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  servidor: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  wifi: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  nota: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  tarjeta: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  otro: "bg-muted text-muted-foreground",
};

interface Props {
  category: string;
  className?: string;
  iconClassName?: string;
}

export default function VaultCategoryIcon({ category, className, iconClassName }: Props) {
  const key = (category in CATEGORY_ICON ? category : "otro") as VaultCategory;
  const Icon = CATEGORY_ICON[key];
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
        CATEGORY_TINT[key],
        className,
      )}
    >
      <Icon className={cn("h-4 w-4", iconClassName)} />
    </span>
  );
}

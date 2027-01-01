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
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-slate-300",
        className,
      )}
    >
      <Icon className={cn("h-4 w-4", iconClassName)} />
    </span>
  );
}

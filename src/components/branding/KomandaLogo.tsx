import { useEffect, useState } from "react";
import { LayoutDashboard } from "lucide-react";
import { usePlatformIdentity } from "@/hooks/usePlatformIdentity";
import { platformIdentityService } from "@/services/platformIdentityService";
import { cn } from "@/lib/utils";

type KomandaLogoVariant = "sidebar" | "auth" | "hub";

interface KomandaLogoProps {
  variant?: KomandaLogoVariant;
  className?: string;
}

const IMAGEN_CLASS: Record<KomandaLogoVariant, string> = {
  sidebar: "h-8 w-auto object-contain rounded-lg max-w-[160px]",
  auth: "h-10 w-auto object-contain rounded-lg max-w-[180px]",
  hub: "max-h-10 max-w-[92px] object-contain rounded-lg",
};

const FALLBACK_CLASS: Record<KomandaLogoVariant, string> = {
  sidebar:
    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-950/50",
  auth:
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-950/50",
  hub:
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm shadow-indigo-950/50",
};

const ICONO_CLASS: Record<KomandaLogoVariant, string> = {
  sidebar: "h-4 w-4",
  auth: "h-5 w-5",
  hub: "h-5 w-5",
};

/**
 * Logotipo oficial de Komanda leído desde `platform_identity.logo_oscuro`.
 * La URL incluye la versión de `actualizado_en` para evitar caché obsoleta y,
 * si no existe archivo o falla la carga, cae al isotipo índigo de respaldo.
 */
export function KomandaLogo({ variant = "sidebar", className }: KomandaLogoProps) {
  const { data: identidad } = usePlatformIdentity();
  const rutaLogo = identidad?.logo_oscuro ?? identidad?.logo_claro ?? null;
  const logoUrl = platformIdentityService.urlLogotipo(rutaLogo, identidad?.actualizado_en);
  const [errorCarga, setErrorCarga] = useState(false);

  useEffect(() => {
    setErrorCarga(false);
  }, [logoUrl]);

  if (logoUrl && !errorCarga) {
    return (
      <img
        src={logoUrl}
        alt="Komanda"
        loading="eager"
        decoding="async"
        onError={() => setErrorCarga(true)}
        className={cn(IMAGEN_CLASS[variant], className)}
      />
    );
  }

  return (
    <div className={cn(FALLBACK_CLASS[variant], className)} aria-hidden="true">
      <LayoutDashboard className={ICONO_CLASS[variant]} />
    </div>
  );
}

export default KomandaLogo;

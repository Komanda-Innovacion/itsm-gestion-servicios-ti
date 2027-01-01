import { cn } from "@/lib/utils";

/**
 * Barra de progreso superior ultra delgada para indicar navegación entre rutas
 * sin bloquear la interfaz ni mostrar un spinner circular centrado.
 */
export function RouteProgressBar({ className }: { className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label="Cargando página"
      aria-busy="true"
      className="fixed top-0 left-0 right-0 z-50 h-[2px] overflow-hidden"
    >
      <div
        className={cn(
          "h-full w-1/3 rounded-full bg-indigo-500/80 animate-route-progress motion-reduce:animate-none",
          className,
        )}
      />
    </div>
  );
}

interface RouteFallbackProps {
  /**
   * `shell`: fallback dentro del área de contenido de la app (mantiene el layout).
   * `public`: fallback de página completa para rutas públicas o verificación de sesión.
   */
  variant?: "shell" | "public";
  className?: string;
}

/**
 * Fallback global de Suspense: barra superior discreta + skeleton sutil dentro
 * del área de contenido, evitando el parpadeo brusco de un spinner centrado.
 */
export function RouteFallback({ variant = "shell", className }: RouteFallbackProps) {
  const isPublic = variant === "public";

  return (
    <>
      <RouteProgressBar />
      <div
        aria-busy="true"
        aria-label="Cargando contenido"
        className={cn(
          "min-h-screen w-full bg-[#0B0E14] p-4 md:p-6",
          isPublic && "bg-background text-foreground",
          className,
        )}
      >
        <div
          aria-hidden="true"
          className={cn(
            "mx-auto flex w-full max-w-6xl flex-col gap-4",
            isPublic && "max-w-md pt-16",
          )}
        >
          <div className="h-7 w-48 animate-pulse rounded-md bg-white/[0.06] motion-reduce:animate-none" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded-md bg-white/[0.04] motion-reduce:animate-none" />
          <div className="mt-2 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-xl bg-white/[0.04] motion-reduce:animate-none"
              />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

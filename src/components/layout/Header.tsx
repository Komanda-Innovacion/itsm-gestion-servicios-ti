import React, { useEffect } from "react";
import { Copy, Menu } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import UserProfile from "./UserProfile";
import GlobalSearch from "./GlobalSearch";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "react-router-dom";
import { NotificationBell } from "./NotificationBell";
import { useUbicacionApp } from "@/contexts/LocationContext";
import { useSidebar } from "@/components/ui/sidebar";

async function copiarAlPortapapeles(texto: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(texto);
      return;
    } catch {
      // Continuar con el mecanismo de respaldo.
    }
  }

  if (typeof document.execCommand !== "function") {
    throw new Error("No se pudo copiar");
  }

  const area = document.createElement("textarea");
  area.value = texto;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const copiado = document.execCommand("copy");
  document.body.removeChild(area);
  if (!copiado) throw new Error("No se pudo copiar");
}

const Header: React.FC = () => {
  const { user } = useAuth();
  const ubicacion = useUbicacionApp();
  const { setOpenMobile } = useSidebar();
  const { migas } = ubicacion;

  const migaActual = migas[migas.length - 1];

  useEffect(() => {
    document.title = ubicacion.tituloDocumento;
  }, [ubicacion.tituloDocumento]);

  const handleCopiarId = async (valor: string) => {
    try {
      await copiarAlPortapapeles(valor);
      toast.success("ID copiado al portapapeles");
    } catch {
      toast.error("No se pudo copiar el ID");
    }
  };

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-white/[0.06] bg-[#0B0E14]/90 px-4 backdrop-blur-md md:gap-3 md:px-6">
      {/* Móvil: menú limpio + ubicación actual */}
      <div className="flex min-w-0 flex-1 items-center gap-1.5 md:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setOpenMobile(true)}
          aria-label="Abrir menú de navegación"
          className="-ml-2 h-9 w-9 shrink-0 text-slate-200 hover:bg-white/[0.06] hover:text-slate-50"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>
        <span
          aria-current="page"
          className="truncate text-[15px] font-semibold tracking-tight text-slate-50"
        >
          {migaActual?.etiqueta ?? "Komanda"}
        </span>
      </div>

      {/* Desktop: ruta completa, padres navegables y acción de copiar ID */}
      <nav aria-label="Ruta de navegación" className="hidden min-w-0 flex-1 items-center md:flex">
        <ol className="flex min-w-0 items-center gap-1.5 text-[13px]">
          {migas.map((miga, indice) => {
            const esUltima = indice === migas.length - 1;
            return (
              <li key={`${miga.etiqueta}-${indice}`} className="flex min-w-0 items-center gap-1.5">
                {indice > 0 && (
                  <span aria-hidden="true" className="select-none text-muted-foreground/40">
                    /
                  </span>
                )}
                {esUltima ? (
                  <span className="group flex min-w-0 items-center gap-1">
                    <span
                      aria-current="page"
                      className="truncate font-medium text-slate-100"
                    >
                      {miga.etiqueta}
                    </span>
                    {miga.copiar && (
                      <button
                        type="button"
                        onClick={() => void handleCopiarId(miga.copiar!)}
                        aria-label={`Copiar ID ${miga.copiar}`}
                        title="Copiar ID"
                        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-500 opacity-0 transition-all hover:bg-white/10 hover:text-slate-200 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-indigo-400 group-hover:opacity-100"
                      >
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                ) : miga.to ? (
                  <Link
                    to={miga.to}
                    className="truncate text-slate-400 transition-colors hover:text-slate-200"
                  >
                    {miga.etiqueta}
                  </Link>
                ) : (
                  <span className="truncate text-slate-400">{miga.etiqueta}</span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-1.5 md:gap-3">
        <GlobalSearch />

        <NotificationBell />

        {user ? (
          <UserProfile />
        ) : (
          <Button asChild variant="ghost" size="sm">
            <Link to="/auth">Iniciar Sesión</Link>
          </Button>
        )}
      </div>
    </header>
  );
};
export default Header;

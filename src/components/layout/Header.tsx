import React, { useEffect } from "react";
import { ArrowLeft, Copy, Menu } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import UserProfile from "./UserProfile";
import GlobalSearch from "./GlobalSearch";
import { useAuth } from "@/contexts/AuthContext";
import { Link, useLocation } from "react-router-dom";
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
  const { pathname } = useLocation();
  const ubicacion = useUbicacionApp();
  const { setOpenMobile } = useSidebar();
  const { migas, esDetalle } = ubicacion;

  const migaActual = migas[migas.length - 1];
  const migaPadre = migas.length > 1 ? migas[migas.length - 2] : undefined;
  const rutaActual = pathname.replace(/\/+$/, "") || "/";
  const mostrarVolverMovil = Boolean(migaPadre?.to) && (esDetalle || migaPadre?.to !== rutaActual);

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
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border/70 bg-background/85 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:gap-4 md:px-6">
      {/* Móvil: botón hamburguesa para abrir el Sidebar en Sheet */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpenMobile(true)}
        aria-label="Abrir menú de navegación"
        className="shrink-0 text-slate-200 hover:bg-white/[0.06] hover:text-slate-50 md:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </Button>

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

      {/* Móvil: solo el nivel inmediato superior para no romper la altura de la barra */}
      <nav aria-label="Ruta de navegación" className="flex min-w-0 flex-1 items-center md:hidden">
        {mostrarVolverMovil && migaPadre?.to ? (
          <Link
            to={migaPadre.to}
            className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md px-1.5 py-1 text-[13px] text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-200"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{migaPadre.etiqueta}</span>
          </Link>
        ) : (
          <span
            aria-current="page"
            className="truncate text-[13px] font-medium text-slate-100"
          >
            {migaActual?.etiqueta ?? "Komanda"}
          </span>
        )}
      </nav>

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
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

/**
 * Navegación interna del módulo de Servicios.
 *
 * El módulo tiene nueve rutas (panel, catálogo, vencimientos, pagos,
 * proveedores, notificaciones, configuración, alta y detalle). Antes de este
 * módulo sólo el sidebar exponía esos destinos, así que entrar por un enlace
 * externo dejaba al usuario sin contexto de dónde estaba. La barra vive en
 * todas las pantallas del módulo y filtra la sección de configuración a los
 * roles que realmente pueden abrirla.
 */
import { NavLink } from "react-router-dom";
import {
  BellRing,
  Building2,
  CalendarClock,
  LayoutDashboard,
  Receipt,
  Repeat,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";

interface ItemNav {
  to: string;
  etiqueta: string;
  icon: LucideIcon;
  exacto?: boolean;
  soloAdmin?: boolean;
}

const ITEMS: ItemNav[] = [
  { to: "/servicios", etiqueta: "Panel", icon: LayoutDashboard, exacto: true },
  { to: "/servicios/suscripciones", etiqueta: "Suscripciones", icon: Repeat },
  { to: "/servicios/vencimientos", etiqueta: "Vencimientos", icon: CalendarClock },
  { to: "/servicios/pagos", etiqueta: "Pagos", icon: Receipt },
  { to: "/servicios/proveedores", etiqueta: "Proveedores", icon: Building2 },
  { to: "/servicios/notificaciones", etiqueta: "Notificaciones", icon: BellRing },
  { to: "/servicios/configuracion", etiqueta: "Configuración", icon: Settings2, soloAdmin: true },
];

export const ServiciosNav = ({ className }: { className?: string }) => {
  const { isAdmin } = useAuth();
  const items = ITEMS.filter((item) => !item.soloAdmin || isAdmin);

  return (
    <nav
      aria-label="Secciones del módulo de Servicios"
      className={cn(
        "sticky top-16 z-20 -mx-4 border-b border-white/[0.06] bg-[#0B0E14]/95 backdrop-blur md:-mx-6",
        className,
      )}
    >
      <ul className="flex h-12 items-stretch gap-1 overflow-x-auto px-4 [scrollbar-width:none] md:px-6 [&::-webkit-scrollbar]:hidden">
        {items.map((item) => (
          <li key={item.to} className="flex shrink-0">
            <NavLink
              to={item.to}
              end={item.exacto}
              className={({ isActive }) =>
                cn(
                  "relative flex items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500/20",
                  isActive
                    ? "border-indigo-500 text-slate-100"
                    : "border-transparent text-slate-400 hover:text-slate-100",
                )
              }
            >
              <item.icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="whitespace-nowrap">{item.etiqueta}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};

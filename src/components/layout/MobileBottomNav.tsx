import { Link, useLocation } from "react-router-dom";
import {
  BarChart3,
  Bot,
  LayoutDashboard,
  MoreHorizontal,
  Ticket,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSidebar } from "@/components/ui/sidebar";

interface MobileTabItem {
  label: string;
  to: string;
  icon: LucideIcon;
  isActive: (pathname: string) => boolean;
}

const TABS: MobileTabItem[] = [
  {
    label: "Dashboard",
    to: "/",
    icon: LayoutDashboard,
    isActive: (pathname) => pathname === "/",
  },
  {
    label: "Tickets",
    to: "/helpdesk/tickets",
    icon: Ticket,
    isActive: (pathname) =>
      pathname === "/helpdesk/tickets" || pathname.startsWith("/helpdesk/tickets/"),
  },
  {
    label: "Estadísticas",
    to: "/estadisticas",
    icon: BarChart3,
    isActive: (pathname) => pathname === "/estadisticas" || pathname.startsWith("/estadisticas/"),
  },
  {
    label: "Asistente IA",
    to: "/ai-assistant/chat",
    icon: Bot,
    isActive: (pathname) =>
      pathname === "/ai-assistant/chat" || pathname.startsWith("/ai-assistant/"),
  },
];

const MobileBottomNav = () => {
  const { pathname } = useLocation();
  const { openMobile, setOpenMobile } = useSidebar();
  const rutaSecundaria = !TABS.some((tab) => tab.isActive(pathname));
  const masActivo = openMobile || rutaSecundaria;

  return (
    <nav
      aria-label="Navegación principal móvil"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.06] bg-[#0B0E14]/90 pb-safe backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex h-16 max-w-lg items-stretch justify-between px-1.5 py-1.5">
        {TABS.map((tab) => {
          const activo = tab.isActive(pathname);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={activo ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[10px] font-medium transition-colors active:scale-95",
                activo
                  ? "bg-indigo-500/10 text-indigo-400"
                  : "text-slate-400 hover:text-slate-200",
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{tab.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setOpenMobile(true)}
          aria-label="Abrir más opciones de navegación"
          aria-expanded={openMobile}
          className={cn(
            "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 text-[10px] font-medium transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
            masActivo
              ? "bg-indigo-500/10 text-indigo-400"
              : "text-slate-400 hover:text-slate-200",
          )}
        >
          <MoreHorizontal className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
          <span className="max-w-full truncate">Más</span>
        </button>
      </div>
    </nav>
  );
};

export default MobileBottomNav;

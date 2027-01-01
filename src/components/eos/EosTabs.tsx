import { Link, useLocation } from "react-router-dom";
import { AlertCircle, BarChart3, Calendar, FileText, LayoutDashboard, Network, Target } from "lucide-react";
import { cn } from "@/lib/utils";

const SECCIONES = [
  { href: "/gestion/eos", label: "Resumen", icon: LayoutDashboard, exact: true },
  { href: "/gestion/eos/vto", label: "Visión / VTO", icon: FileText },
  { href: "/gestion/eos/rocks", label: "Rocas", icon: Target },
  { href: "/gestion/eos/scorecard", label: "Scorecard", icon: BarChart3 },
  { href: "/gestion/eos/l10", label: "Reuniones L10", icon: Calendar },
  { href: "/gestion/eos/issues", label: "Problemas / IDS", icon: AlertCircle },
  { href: "/gestion/eos/asientos", label: "Asientos", icon: Network },
];

export function EosTabs() {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Secciones de EOS"
      className="inline-flex h-9 w-fit max-w-full items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap rounded-lg border border-white/[0.06] bg-white/[0.03] p-1 text-slate-400"
    >
      {SECCIONES.map((seccion) => {
        const active = seccion.exact
          ? pathname === seccion.href
          : pathname === seccion.href || pathname.startsWith(`${seccion.href}/`);
        return (
          <Link
            key={seccion.href}
            to={seccion.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              active
                ? "bg-white/[0.08] text-slate-50"
                : "text-slate-400 hover:text-slate-200",
            )}
          >
            <seccion.icon className="h-3.5 w-3.5" />
            {seccion.label}
          </Link>
        );
      })}
    </nav>
  );
}

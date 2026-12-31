import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  CreditCard,
  LayoutDashboard,
  Newspaper,
  Search,
  Settings,
  Ticket as TicketIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

interface TicketResult {
  id: string;
  ticket_number: string;
  title: string;
  status: string;
  sender_name: string | null;
  sender_email: string | null;
  helpdesk_clients?: { full_name?: string | null } | { full_name?: string | null }[] | null;
}

interface SearchItem {
  id: string;
  group: "tickets" | "navigation";
  label: string;
  description?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
}

const QUICK_NAVIGATION = [
  { label: "Dashboard", path: "/", icon: LayoutDashboard },
  { label: "Estadísticas", path: "/estadisticas", icon: BarChart3 },
  { label: "Tickets", path: "/helpdesk/tickets", icon: TicketIcon },
  { label: "Base de Conocimiento", path: "/helpdesk/knowledge", icon: BookOpen },
  { label: "Noticias", path: "/helpdesk/news", icon: Newspaper },
  { label: "Servicios", path: "/servicios", icon: CreditCard },
  { label: "Configuración", path: "/configuracion", icon: Settings },
];

function obtenerCliente(ticket: TicketResult): string | null {
  const cliente = ticket.helpdesk_clients;
  if (Array.isArray(cliente)) {
    return cliente[0]?.full_name ?? ticket.sender_name ?? null;
  }
  return cliente?.full_name ?? ticket.sender_name ?? null;
}

const GlobalSearch: React.FC = () => {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [allTickets, setAllTickets] = useState<TicketResult[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const term = query.trim().toLowerCase();

  useEffect(() => {
    if (!term) {
      setAllTickets([]);
      setLoadingTickets(false);
      return;
    }

    let cancelled = false;
    setLoadingTickets(true);
    const timer = window.setTimeout(async () => {
      const { data, error } = await supabase
        .from("tickets" as never)
        .select(
          "id, ticket_number, title, status, sender_name, sender_email, helpdesk_clients(full_name)",
        )
        .order("updated_at", { ascending: false })
        .limit(200);

      if (cancelled) return;
      if (error || !Array.isArray(data)) {
        setAllTickets([]);
      } else {
        setAllTickets(data as unknown as TicketResult[]);
      }
      setLoadingTickets(false);
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [term]);

  const ticketResults = useMemo(() => {
    if (!term) return [];
    return allTickets
      .filter((ticket) => {
        const cliente = obtenerCliente(ticket) ?? "";
        const campos = [
          ticket.ticket_number,
          ticket.title,
          cliente,
          ticket.sender_name ?? "",
          ticket.sender_email ?? "",
        ];
        return campos.some((campo) => campo.toLowerCase().includes(term));
      })
      .slice(0, 6);
  }, [allTickets, term]);

  const navigationResults = useMemo(() => {
    if (!term) return QUICK_NAVIGATION;
    return QUICK_NAVIGATION.filter((item) => item.label.toLowerCase().includes(term));
  }, [term]);

  const items = useMemo<SearchItem[]>(() => {
    const tickets: SearchItem[] = ticketResults.map((ticket) => {
      const cliente = obtenerCliente(ticket);
      return {
        id: `ticket-${ticket.id}`,
        group: "tickets",
        label: `#${ticket.ticket_number} · ${ticket.title}`,
        description: cliente ?? ticket.sender_email ?? undefined,
        icon: TicketIcon,
        onSelect: () => {
          setOpen(false);
          setQuery("");
          navigate(`/helpdesk/tickets/${ticket.id}`);
        },
      };
    });

    const navigation: SearchItem[] = navigationResults.map((item) => ({
      id: `nav-${item.path}`,
      group: "navigation",
      label: item.label,
      icon: item.icon,
      onSelect: () => {
        setOpen(false);
        setQuery("");
        navigate(item.path);
      },
    }));

    return [...tickets, ...navigation];
  }, [navigate, navigationResults, ticketResults]);

  useEffect(() => {
    setActiveIndex(0);
  }, [term]);

  useEffect(() => {
    if (activeIndex >= items.length) {
      setActiveIndex(items.length > 0 ? items.length - 1 : 0);
    }
  }, [activeIndex, items.length]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      if (items.length > 0) {
        setActiveIndex((prev) => (prev + 1) % items.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (items.length > 0) {
        setActiveIndex((prev) => (prev - 1 + items.length) % items.length);
      }
      return;
    }

    if (event.key === "Enter") {
      if (!open) return;
      event.preventDefault();
      const item = items[activeIndex];
      if (item) item.onSelect();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  const handleSelect = useCallback((item: SearchItem) => {
    item.onSelect();
  }, []);

  const ticketItems = items.filter((item) => item.group === "tickets");
  const navigationItems = items.filter((item) => item.group === "navigation");

  const renderGroup = (title: string, groupItems: SearchItem[]) => {
    if (groupItems.length === 0) return null;
    return (
      <div className="py-1">
        <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </p>
        {groupItems.map((item) => {
          const index = items.findIndex((candidate) => candidate.id === item.id);
          const active = index === activeIndex;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              id={`global-search-item-${item.id}`}
              type="button"
              role="option"
              aria-selected={active}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => handleSelect(item)}
              className={cn(
                "flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors",
                active
                  ? "bg-white/[0.06] text-slate-100"
                  : "text-slate-300 hover:bg-white/[0.04] hover:text-slate-100",
              )}
            >
              <Icon className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.label}</span>
                {item.description && (
                  <span className="block truncate text-xs text-slate-500">
                    {item.description}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div ref={containerRef} className="relative hidden w-72 md:block">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder="Buscar..."
          aria-label="Buscar en el sistema"
          role="combobox"
          aria-expanded={open}
          aria-controls="global-search-results"
          aria-activedescendant={
            open && items[activeIndex] ? `global-search-item-${items[activeIndex].id}` : undefined
          }
          className="h-9 w-full rounded-lg border border-white/10 bg-white/[0.04] pl-9 pr-14 text-sm text-slate-100 placeholder:text-slate-500 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-slate-500">
          <span className="hidden lg:inline">⌘K</span>
          <span className="lg:hidden">Ctrl K</span>
        </kbd>
      </div>

      {open && (
        <div
          id="global-search-results"
          role="listbox"
          className="absolute right-0 top-full z-50 mt-2 max-h-[420px] w-[420px] overflow-y-auto rounded-xl border border-white/10 bg-[#131722] shadow-2xl shadow-black/80"
        >
          {ticketItems.length > 0 && renderGroup("Tickets", ticketItems)}
          {navigationItems.length > 0 && renderGroup("Navegación rápida", navigationItems)}
          {loadingTickets && term && ticketItems.length === 0 && (
            <p className="px-3 py-3 text-xs text-slate-500">Buscando tickets...</p>
          )}
          {!loadingTickets && items.length === 0 && (
            <p className="px-3 py-6 text-center text-sm text-slate-500">
              Sin resultados para “{query.trim()}”
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default GlobalSearch;

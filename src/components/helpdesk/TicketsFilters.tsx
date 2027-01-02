import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpDown, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { Combobox } from "@/components/ui/combobox";
import { SearchInput } from "@/components/ui/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { helpdeskClientService } from "@/services/helpdeskClientService";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { CANAL_OPTIONS, type CanalOficial } from "@/types/channels";
import { cn } from "@/lib/utils";
import { TICKET_SORT_OPTIONS, type TicketSort } from "@/utils/ticketSorting";
import {
  TICKET_POPOVER,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
} from "./ticketDarkStyles";

interface AssigneeOption {
  id: string;
  full_name: string | null;
  username: string | null;
  role: string;
}

interface TicketsFiltersProps {
  filters: {
    status: string;
    priority: string;
    calculated_priority: string;
    category: string;
    search: string;
    assigneeId: string;
    clientId: string;
    branchId: string;
    policyTier: string;
    slaStatus: string;
    channel?: string;
  };
  onFiltersChange: (filters: any) => void;
  sort: TicketSort;
  onSortChange: (sort: TicketSort) => void;
}

type QuickTab = "todos" | "abiertos" | "vencidos" | "cerrados";

const QUICK_TABS: { value: QuickTab; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "abiertos", label: "Abiertos" },
  { value: "vencidos", label: "Vencidos" },
  { value: "cerrados", label: "Cerrados" },
];

export function TicketsFilters({
  filters,
  onFiltersChange,
  sort,
  onSortChange,
}: TicketsFiltersProps) {
  const { isAdmin } = useAuth();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
  });

  const { data: clients } = useQuery({
    queryKey: ["helpdesk-clients"],
    queryFn: () => helpdeskClientService.fetchClients(),
  });

  const { data: assignees } = useQuery({
    queryKey: ["admin-users"],
    enabled: isAdmin,
    queryFn: async (): Promise<AssigneeOption[]> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, username, role")
        .in("role", ["admin", "tecnico", "owner"])
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return data as AssigneeOption[];
    },
  });

  const { data: branches } = useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("branches")
        .select("id, name, accounts(commercial_name)")
        .eq("operational_status", "production")
        .order("name");
      if (error) throw error;
      return data;
    },
  });

  const activeTab: QuickTab =
    filters.slaStatus === "overdue"
      ? "vencidos"
      : filters.status === "cerrado"
        ? "cerrados"
        : filters.status === "todos"
          ? "todos"
          : "abiertos";

  const selectQuickTab = (tab: QuickTab) => {
    if (tab === "todos") {
      onFiltersChange({ ...filters, status: "todos", slaStatus: "" });
    } else if (tab === "abiertos") {
      onFiltersChange({ ...filters, status: "abiertos", slaStatus: "" });
    } else if (tab === "vencidos") {
      onFiltersChange({ ...filters, status: "", slaStatus: "overdue" });
    } else {
      onFiltersChange({ ...filters, status: "cerrado", slaStatus: "" });
    }
  };

  const activeFiltersCount = [
    filters.clientId,
    filters.branchId,
    filters.priority,
    filters.category,
    isAdmin ? filters.assigneeId : "",
    filters.channel,
  ].filter(Boolean).length;

  const hasActiveFilters = activeFiltersCount > 0;

  const clearFilters = () => {
    onFiltersChange({
      ...filters,
      priority: "",
      calculated_priority: "",
      category: "",
      assigneeId: "",
      clientId: "",
      branchId: "",
      policyTier: "",
      channel: "",
    });
  };

  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
      {/* Search */}
      <SearchInput
        placeholder="Buscar por número, título o cliente..."
        value={filters.search}
        onChange={(search) => onFiltersChange({ ...filters, search })}
        className="min-w-0 flex-1"
        inputClassName="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] text-sm text-slate-100 placeholder:text-slate-500 focus-visible:ring-indigo-500/60"
      />

      {/* Quick status tabs */}
      <div
        role="tablist"
        aria-label="Vista rápida de tickets"
        className="inline-flex h-9 shrink-0 items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5"
      >
        {QUICK_TABS.map((tab) => {
          const active = activeTab === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectQuickTab(tab.value)}
              className={cn(
                "ki-focus-ring inline-flex h-8 items-center rounded-md px-3 text-xs font-medium transition-colors",
                active
                  ? "bg-white/[0.08] text-slate-50 shadow-none"
                  : "text-slate-400 hover:text-slate-200",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filter popover */}
      <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Filtros de tickets${activeFiltersCount > 0 ? `, ${activeFiltersCount} activos` : ""}`}
            className={cn(
              "ki-focus-ring inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors",
              hasActiveFilters
                ? "border-indigo-500/40 bg-indigo-500/10 text-indigo-100 hover:bg-indigo-500/15"
                : "border-white/[0.08] bg-white/[0.03] text-slate-200 hover:border-white/[0.14] hover:bg-white/[0.05]",
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Filtros
            <span
              className={cn(
                "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums",
                hasActiveFilters
                  ? "bg-indigo-600 text-white"
                  : "bg-white/[0.07] text-slate-400",
              )}
            >
              {activeFiltersCount}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className={cn(TICKET_POPOVER, "w-[min(30rem,calc(100vw-2rem))] p-4")}
        >
          <div className="flex items-center justify-between gap-3 pb-3">
            <div>
              <p className="text-sm font-medium text-slate-100">Filtros de tickets</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {activeFiltersCount === 0
                  ? "Sin filtros activos"
                  : `${activeFiltersCount} ${activeFiltersCount === 1 ? "filtro activo" : "filtros activos"}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={clearFilters}
                disabled={!hasActiveFilters}
                className={cn(
                  "ki-focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors disabled:pointer-events-none disabled:opacity-40",
                  hasActiveFilters
                    ? "text-indigo-300 hover:bg-indigo-500/10 hover:text-indigo-200"
                    : "text-slate-400",
                )}
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Limpiar
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Cerrar filtros de tickets"
                className="ki-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid gap-3 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Cliente
              </label>
              <Combobox
                value={filters.clientId || ""}
                onChange={(value) => onFiltersChange({ ...filters, clientId: value })}
                options={[
                  { value: "", label: "Todos los clientes" },
                  ...(clients?.map((client) => ({
                    value: client.id,
                    label: client.full_name || "Sin nombre",
                  })) || []),
                ]}
                placeholder="Todos los clientes"
                searchPlaceholder="Buscar cliente..."
                emptyText="No se encontró el cliente."
                className="h-9 w-full justify-between rounded-lg border-white/[0.08] bg-white/[0.03] text-xs font-normal text-slate-100 hover:bg-white/[0.05] hover:text-slate-100"
                contentClassName={cn(TICKET_POPOVER, "w-[260px] p-0")}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Sucursal
              </label>
              <Combobox
                value={filters.branchId || ""}
                onChange={(value) => onFiltersChange({ ...filters, branchId: value })}
                options={[
                  { value: "", label: "Todas las sucursales" },
                  ...(branches?.map((branch: any) => ({
                    value: branch.id,
                    label: `${branch.name} (${branch.accounts?.commercial_name})`,
                  })) || []),
                ]}
                placeholder="Todas las sucursales"
                searchPlaceholder="Buscar sucursal..."
                emptyText="No se encontró la sucursal."
                className="h-9 w-full justify-between rounded-lg border-white/[0.08] bg-white/[0.03] text-xs font-normal text-slate-100 hover:bg-white/[0.05] hover:text-slate-100"
                contentClassName={cn(TICKET_POPOVER, "w-[260px] p-0")}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Prioridad
              </label>
              <Select
                value={filters.priority || "all"}
                onValueChange={(value) =>
                  onFiltersChange({ ...filters, priority: value === "all" ? "" : value })
                }
              >
                <SelectTrigger className={TICKET_SELECT_TRIGGER}>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent className={TICKET_POPOVER}>
                  <SelectItem value="all" className={TICKET_SELECT_ITEM}>
                    Todas las prioridades
                  </SelectItem>
                  <SelectItem value="baja" className={TICKET_SELECT_ITEM}>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-slate-400" />
                      Baja
                    </span>
                  </SelectItem>
                  <SelectItem value="media" className={TICKET_SELECT_ITEM}>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-sky-400" />
                      Media
                    </span>
                  </SelectItem>
                  <SelectItem value="alta" className={TICKET_SELECT_ITEM}>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-orange-400" />
                      Alta
                    </span>
                  </SelectItem>
                  <SelectItem value="critica" className={TICKET_SELECT_ITEM}>
                    <span className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-red-400" />
                      Crítica
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Categoría
              </label>
              <Select
                value={filters.category || "all"}
                onValueChange={(value) =>
                  onFiltersChange({ ...filters, category: value === "all" ? "" : value })
                }
              >
                <SelectTrigger className={TICKET_SELECT_TRIGGER}>
                  <SelectValue placeholder="Todas" />
                </SelectTrigger>
                <SelectContent className={TICKET_POPOVER}>
                  <SelectItem value="all" className={TICKET_SELECT_ITEM}>
                    Todas las categorías
                  </SelectItem>
                  {categories?.map((category) => (
                    <SelectItem
                      key={category.id}
                      value={category.id}
                      className={TICKET_SELECT_ITEM}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: category.color || "#888" }}
                        />
                        {category.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isAdmin && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Agente
                </label>
                <Combobox
                  value={filters.assigneeId || ""}
                  onChange={(value) => onFiltersChange({ ...filters, assigneeId: value })}
                  options={[
                    { value: "", label: "Todo el equipo" },
                    ...(assignees?.map((assignee) => ({
                      value: assignee.id,
                      label: `${assignee.full_name || assignee.username} (${assignee.role === "admin" ? "Admin" : "Técnico"})`,
                    })) || []),
                  ]}
                  placeholder="Todo el equipo"
                  searchPlaceholder="Buscar técnico..."
                  emptyText="No se encontró el técnico."
                  className="h-9 w-full justify-between rounded-lg border-white/[0.08] bg-white/[0.03] text-xs font-normal text-slate-100 hover:bg-white/[0.05] hover:text-slate-100"
                  contentClassName={cn(TICKET_POPOVER, "w-[260px] p-0")}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Canal
              </label>
              <Select
                value={filters.channel || "all"}
                onValueChange={(value) =>
                  onFiltersChange({
                    ...filters,
                    channel: value === "all" ? "" : (value as CanalOficial),
                  })
                }
              >
                <SelectTrigger className={TICKET_SELECT_TRIGGER}>
                  <SelectValue placeholder="Todos" />
                </SelectTrigger>
                <SelectContent className={TICKET_POPOVER}>
                  <SelectItem value="all" className={TICKET_SELECT_ITEM}>
                    Todos los canales
                  </SelectItem>
                  {CANAL_OPTIONS.map((option) => (
                    <SelectItem
                      key={option.value}
                      value={option.value}
                      className={TICKET_SELECT_ITEM}
                    >
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </PopoverContent>
      </Popover>

      {/* Sort selector */}
      <Select value={sort} onValueChange={(value) => onSortChange(value as TicketSort)}>
        <SelectTrigger
          aria-label="Ordenar tickets"
          className="h-9 w-auto shrink-0 gap-1.5 rounded-lg border-white/[0.08] bg-[#131722] px-3 text-xs text-slate-200 hover:border-white/[0.14] hover:bg-white/[0.04] focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:ring-offset-0"
        >
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="text-slate-400">Ordenar:</span>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className={TICKET_POPOVER}>
          {TICKET_SORT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value} className={TICKET_SELECT_ITEM}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

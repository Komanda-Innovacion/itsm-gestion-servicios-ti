import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { es } from "date-fns/locale";
import {
  Bot,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FilePlus2,
  Inbox,
  LifeBuoy,
  Plus,
  Search,
  ShieldCheck,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/portal/PortalBadges";
import { CreatePortalTicketModal } from "@/components/portal/CreatePortalTicketModal";
import { PortalHelpCenterPreview } from "@/components/portal/PortalHelpCenterPreview";
import { portalService } from "@/services/portalService";
import { branchService } from "@/services/branchService";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import {
  calculatePortalStats,
  formatAverageAttention,
  getPortalScopeLabel,
  getPortalTicketTitle,
  getTicketBranchKey,
  getTicketBranchName,
  getTicketRequesterKey,
  getTicketRequesterName,
  isOpenTicketStatus,
  isResolvedTicketStatus,
  isWaitingForResponse,
  PORTAL_PERIOD_DAYS,
  PORTAL_ROLE_LABELS,
} from "@/lib/portalScope";
import type {
  PortalBranch,
  PortalContactRole,
  PortalIdentity,
  PortalTicketItem,
} from "@/types/portal";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_BUTTON_PRIMARY,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
} from "@/components/helpdesk/ticketModalStyles";
import "@/components/intelligence-dashboard/intelligence.css";

type TicketTab = "abiertos" | "esperando" | "resueltos" | "todos";

const TABS: { value: TicketTab; label: string }[] = [
  { value: "abiertos", label: "Abiertos" },
  { value: "esperando", label: "Esperando respuesta" },
  { value: "resueltos", label: "Resueltos" },
  { value: "todos", label: "Todos" },
];

const PAGE_SIZE = 12;

function formatUpdated(ticket: PortalTicketItem): string {
  const raw = ticket.updated_at ?? ticket.created_at;
  if (!raw) return "—";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "—";
  return formatDistanceToNow(date, { addSuffix: true, locale: es });
}

function KpiCard({
  icon,
  label,
  value,
  hint,
  indicator,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  hint?: string;
  indicator?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-4 text-slate-100 shadow-none">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</p>
        <span className="rounded-lg bg-white/[0.04] p-1.5 text-indigo-300">{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-50">{value}</p>
      {indicator}
      {hint && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

export default function PortalHome() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile, role, isAdmin, isTechnician } = useAuth();
  const { data: identity, isLoading: identityLoading } = usePortalIdentity();

  const [previewMode, setPreviewMode] = useState(false);
  const [previewRole, setPreviewRole] = useState<PortalContactRole>("corporate");
  const [modalOpen, setModalOpen] = useState(false);
  const [tab, setTab] = useState<TicketTab>("abiertos");
  const [searchQuery, setSearchQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [requesterFilter, setRequesterFilter] = useState("all");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const isInternalStaff =
    isAdmin ||
    isTechnician ||
    role === "auditor" ||
    role === "owner" ||
    ["admin", "owner", "tecnico", "auditor"].includes(profile?.role ?? "");

  const canPreview = isInternalStaff && !identity && !identityLoading;
  const showPreview = canPreview && previewMode;

  const { data: previewBranches = [] } = useQuery({
    queryKey: ["portal-preview-branches"],
    queryFn: async (): Promise<PortalBranch[]> => {
      const branches = await branchService.fetchAll();
      return branches.map((branch) => ({ id: branch.id, name: branch.name }));
    },
    enabled: showPreview,
    staleTime: 5 * 60 * 1000,
  });

  const isPreview = !identity && showPreview;

  const {
    data: tickets = [],
    isLoading: ticketsLoading,
    error: ticketsError,
  } = useQuery({
    queryKey: ["portal-tickets", identity?.contactId ?? (showPreview ? "preview" : "none")],
    queryFn: () => portalService.fetchPortalTickets(),
    enabled: Boolean(identity) || showPreview,
    staleTime: 30 * 1000,
  });

  const previewPrimaryBranch = useMemo<PortalBranch | null>(() => {
    if (!isPreview) return null;
    const branchWithTickets = previewBranches.find((branch) =>
      tickets.some((ticket) => ticket.branch_id === branch.id),
    );
    return branchWithTickets ?? previewBranches[0] ?? null;
  }, [isPreview, previewBranches, tickets]);

  const previewIdentity = useMemo<PortalIdentity>(() => {
    const simulatedBranches =
      previewRole === "corporate"
        ? previewBranches
        : previewPrimaryBranch
          ? [previewPrimaryBranch]
          : [];
    return {
      clientId: "",
      contactId: "",
      fullName: profile?.full_name || user?.email || "Personal interno",
      email: user?.email ?? "",
      role: previewRole,
      accountId: null,
      accountName: null,
      businessUnitId: previewPrimaryBranch?.id ?? null,
      businessUnitName: previewPrimaryBranch?.name ?? null,
      branches: simulatedBranches,
      allBranchesAccess: previewRole === "corporate",
      isLegacyClient: false,
    };
  }, [
    previewBranches,
    previewPrimaryBranch,
    previewRole,
    profile?.full_name,
    user?.email,
  ]);

  const effectiveIdentity = identity ?? (showPreview ? previewIdentity : null);

  // Simula el alcance de cada rol de cliente en vista previa (el staff ve
  // todos los tickets por RLS, por lo que el filtro se aplica en cliente).
  const scopedTickets = useMemo<PortalTicketItem[]>(() => {
    if (!isPreview || !effectiveIdentity) return tickets;
    if (previewRole === "corporate") return tickets;

    const targetBranchId = previewIdentity.branches[0]?.id ?? null;
    const inBranch = (ticket: PortalTicketItem) =>
      !targetBranchId || ticket.branch_id === targetBranchId;

    if (previewRole === "manager") {
      return tickets.filter(inBranch);
    }

    const currentPreviewUserId = user?.id ?? "";
    return tickets.filter(
      (ticket) =>
        inBranch(ticket) &&
        Boolean(currentPreviewUserId) &&
        ticket.created_by === currentPreviewUserId,
    );
  }, [isPreview, effectiveIdentity, previewRole, previewIdentity.branches, tickets, user?.id]);

  useEffect(() => {
    setBranchFilter("all");
    setRequesterFilter("all");
    setVisibleLimit(PAGE_SIZE);
  }, [effectiveIdentity?.contactId, effectiveIdentity?.role, isPreview]);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
  }, [tab, searchQuery, branchFilter, requesterFilter]);

  const ticketIds = useMemo(() => scopedTickets.map((ticket) => ticket.id), [scopedTickets]);

  const { data: lastComments } = useQuery({
    queryKey: ["portal-last-comments", ticketIds],
    queryFn: () => portalService.fetchLastComments(ticketIds),
    enabled: ticketIds.length > 0,
    staleTime: 30 * 1000,
  });

  const currentUserId = user?.id ?? "";
  const showBranchFilter = effectiveIdentity?.role === "corporate";
  const showRequesterFilter =
    effectiveIdentity?.role === "manager" || effectiveIdentity?.role === "corporate";

  const stats = useMemo(
    () =>
      calculatePortalStats(scopedTickets, lastComments, currentUserId, {
        branches: effectiveIdentity?.branches,
        periodDays: PORTAL_PERIOD_DAYS,
      }),
    [scopedTickets, lastComments, currentUserId, effectiveIdentity?.branches],
  );

  const branchOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const branch of effectiveIdentity?.branches ?? []) {
      map.set(branch.id, branch.name);
    }
    for (const ticket of scopedTickets) {
      if (ticket.branch_id && ticket.branches?.name && !map.has(ticket.branch_id)) {
        map.set(ticket.branch_id, ticket.branches.name);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [effectiveIdentity?.branches, scopedTickets]);

  const requesterOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const ticket of scopedTickets) {
      if (
        branchFilter !== "all" &&
        getTicketBranchKey(ticket) !== branchFilter
      ) {
        continue;
      }
      const key = getTicketRequesterKey(ticket);
      if (!map.has(key)) map.set(key, getTicketRequesterName(ticket));
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [scopedTickets, branchFilter]);

  const tabCounts = useMemo(() => {
    const scoped = scopedTickets.filter((ticket) => {
      if (branchFilter !== "all" && getTicketBranchKey(ticket) !== branchFilter) return false;
      if (requesterFilter !== "all" && getTicketRequesterKey(ticket) !== requesterFilter) {
        return false;
      }
      return true;
    });
    return {
      abiertos: scoped.filter((ticket) => isOpenTicketStatus(ticket.status)).length,
      esperando: scoped.filter((ticket) =>
        isWaitingForResponse(ticket, lastComments?.[ticket.id], currentUserId),
      ).length,
      resueltos: scoped.filter((ticket) => isResolvedTicketStatus(ticket.status)).length,
      todos: scoped.length,
    };
  }, [scopedTickets, branchFilter, requesterFilter, lastComments, currentUserId]);

  const filteredTickets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return scopedTickets.filter((ticket) => {
      if (branchFilter !== "all" && getTicketBranchKey(ticket) !== branchFilter) return false;
      if (requesterFilter !== "all" && getTicketRequesterKey(ticket) !== requesterFilter) {
        return false;
      }
      if (query) {
        const haystack = `${ticket.ticket_number ?? ""} ${getPortalTicketTitle(ticket)} ${ticket.title ?? ""}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      const waiting = isWaitingForResponse(ticket, lastComments?.[ticket.id], currentUserId);
      if (tab === "abiertos") return isOpenTicketStatus(ticket.status);
      if (tab === "esperando") return waiting;
      if (tab === "resueltos") return isResolvedTicketStatus(ticket.status);
      return true;
    });
  }, [scopedTickets, branchFilter, requesterFilter, searchQuery, tab, lastComments, currentUserId]);

  const displayedTickets = filteredTickets.slice(0, visibleLimit);
  const remainingTickets = filteredTickets.length - displayedTickets.length;

  const ticketsSectionTitle = isPreview
    ? "Tickets de la mesa de ayuda"
    : effectiveIdentity?.role === "corporate"
      ? "Tickets de la cuenta"
      : effectiveIdentity?.role === "manager"
        ? "Tickets de la sucursal"
        : "Tus tickets";

  function openNewTicket() {
    if (!identity && !canPreview) return;
    setModalOpen(true);
  }

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-5 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Portal de Soporte"
    >
      <div className="mx-auto max-w-6xl space-y-5">
        {/* Encabezado + acciones principales */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-50">
                Portal de Soporte
              </h1>
              {!identityLoading && effectiveIdentity && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-300">
                  <Building2 className="h-3 w-3 text-indigo-300" />
                  {getPortalScopeLabel(effectiveIdentity, { isPreview })}
                </span>
              )}
              {!identityLoading && !identity && !isInternalStaff && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-300">
                  Solo Centro de Ayuda
                </span>
              )}
            </div>
            {!identityLoading && effectiveIdentity && (
              <p className="mt-1.5 text-xs text-slate-400">
                Hola, {effectiveIdentity.fullName}.
                {isPreview
                  ? " Estás explorando el portal con alcance interno de la mesa de ayuda."
                  : " Revisa tus solicitudes o levanta una nueva cuando lo necesites."}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={cn(TICKET_BUTTON_OUTLINE, "h-9 gap-1.5 px-3 text-xs font-medium")}
              onClick={() => navigate("/portal/chat")}
            >
              <Bot className="h-3.5 w-3.5" />
              Asistente IA
            </Button>
            {(identity || canPreview) && (
              <Button
                type="button"
                size="sm"
                className={cn(TICKET_BUTTON_PRIMARY, "h-9 gap-1.5 px-3.5 text-xs font-medium")}
                onClick={openNewTicket}
              >
                <Plus className="h-3.5 w-3.5" />
                Nuevo Ticket
              </Button>
            )}
          </div>
        </div>

        {/* Banner discreto para personal interno sin contacto cliente */}
        {canPreview && (
          <div className="flex flex-col gap-3 rounded-2xl border border-indigo-500/20 bg-indigo-500/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-100">
                  {showPreview ? "Vista previa interna activa" : "Vista previa para personal interno"}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  {showPreview
                    ? `Estás simulando el portal como ${PORTAL_ROLE_LABELS[previewRole]}. Puedes cambiar de rol o salir cuando quieras.`
                    : "Tu cuenta no está vinculada como contacto cliente. Puedes previsualizar el portal o levantar una solicitud de prueba."}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {showPreview && (
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Simular rol:</span>
                  <Select
                    value={previewRole}
                    onValueChange={(value) => setPreviewRole(value as PortalContactRole)}
                  >
                    <SelectTrigger
                      aria-label="Simular rol de cliente"
                      className={cn(TICKET_SELECT_TRIGGER, "h-8 w-[175px] text-xs")}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className={TICKET_SELECT_CONTENT}>
                      {(
                        [
                          "corporate",
                          "manager",
                          "operator",
                          "billing_approver",
                        ] as PortalContactRole[]
                      ).map((roleOption) => (
                        <SelectItem
                          key={roleOption}
                          value={roleOption}
                          className={TICKET_SELECT_ITEM}
                        >
                          {PORTAL_ROLE_LABELS[roleOption]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              {showPreview ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(TICKET_BUTTON_OUTLINE, "h-8 gap-1.5 px-3 text-xs")}
                  onClick={() => {
                    setPreviewMode(false);
                    setPreviewRole("corporate");
                  }}
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  Salir de la vista previa
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(TICKET_BUTTON_OUTLINE, "h-8 gap-1.5 px-3 text-xs")}
                  onClick={() => setPreviewMode(true)}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Previsualizar portal
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1.5 border-indigo-500/30 bg-indigo-500/10 px-3 text-xs font-medium text-indigo-200 hover:bg-indigo-500/15 hover:text-indigo-100 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                onClick={() => setModalOpen(true)}
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                Levantar solicitud de prueba
              </Button>
            </div>
          </div>
        )}

        {/* Usuario autenticado sin contacto cliente ni rol interno */}
        {!identityLoading && !identity && !isInternalStaff && (
          <div className="flex flex-col items-center rounded-2xl border border-white/[0.06] bg-[#131722] px-4 py-8 text-center">
            <LifeBuoy className="mb-3 h-7 w-7 text-indigo-300" />
            <h2 className="text-sm font-medium text-slate-100">
              Tu cuenta aún no está vinculada a un contacto de soporte
            </h2>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
              Puedes consultar el Centro de Ayuda y al Asistente IA. Para crear o dar seguimiento a
              solicitudes, pide a TI que registre tu correo en el directorio de contactos.
            </p>
          </div>
        )}

        {effectiveIdentity && (
          <>
            {/* KPIs del cliente */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard
                icon={<Inbox className="h-4 w-4" />}
                label="Tickets Abiertos"
                value={stats.open}
                hint="Solicitudes activas en tu alcance"
              />
              <KpiCard
                icon={<Clock className="h-4 w-4" />}
                label="Esperando tu respuesta"
                value={stats.waiting}
                indicator={
                  stats.waiting > 0 ? (
                    <span className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-amber-300/90">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      {stats.waiting === 1
                        ? "1 ticket requiere tu respuesta"
                        : `${stats.waiting} tickets requieren tu respuesta`}
                    </span>
                  ) : (
                    <span className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="h-1.5 w-1.5 rounded-full bg-slate-600" />
                      Sin pendientes
                    </span>
                  )
                }
              />
              <KpiCard
                icon={<CheckCircle2 className="h-4 w-4" />}
                label="Resueltos en el periodo"
                value={stats.resolvedInPeriod}
                hint={`Últimos ${PORTAL_PERIOD_DAYS} días`}
              />
              <KpiCard
                icon={<Timer className="h-4 w-4" />}
                label="Tiempo promedio de atención"
                value={formatAverageAttention(stats.avgAttentionHours)}
                hint={`Tickets cerrados · últimos ${PORTAL_PERIOD_DAYS} días`}
              />
            </div>

            {/* Desglose rápido por sucursal para Corporativo */}
            {effectiveIdentity.role === "corporate" && (
              <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-4 text-slate-100 shadow-none">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Resumen por sucursal
                  </p>
                  <span className="text-[11px] text-slate-500">Últimos {PORTAL_PERIOD_DAYS} días</span>
                </div>
                {stats.byBranch.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">
                    Sin sucursales con actividad en el periodo.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {stats.byBranch.map((branch) => (
                      <div
                        key={branch.branchId ?? branch.branchName}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-slate-200">
                            {branch.branchName}
                          </p>
                          <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                            {branch.open} abiertos · {branch.resolved} resueltos
                          </p>
                        </div>
                        {branch.waiting > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400/10 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                            <span className="h-1 w-1 rounded-full bg-amber-400" />
                            {branch.waiting}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Listado interactivo de tickets */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <LifeBuoy className="h-4 w-4 text-indigo-300" />
                  <h2 className="text-sm font-semibold tracking-tight text-slate-100">
                    {ticketsSectionTitle}
                  </h2>
                </div>
                <span className="text-[11px] tabular-nums text-slate-500">
                  {filteredTickets.length} de {scopedTickets.length}
                </span>
              </div>

              <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
                <div className="space-y-3 border-b border-white/[0.06] p-3 sm:p-4">
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div
                      role="tablist"
                      aria-label="Filtrar tickets por estado"
                      className="inline-flex w-fit max-w-full shrink-0 flex-wrap items-center rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5"
                    >
                      {TABS.map((item) => {
                        const active = tab === item.value;
                        return (
                          <button
                            key={item.value}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setTab(item.value)}
                            className={cn(
                              "ki-focus-ring inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                              active
                                ? "bg-white/[0.08] text-slate-50"
                                : "text-slate-400 hover:text-slate-200",
                            )}
                          >
                            {item.label}
                            <span
                              className={cn(
                                "tabular-nums text-[10px]",
                                active ? "text-slate-400" : "text-slate-600",
                              )}
                            >
                              {tabCounts[item.value]}
                            </span>
                            {item.value === "esperando" && tabCounts.esperando > 0 && (
                              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative min-w-0 flex-1 lg:max-w-xs">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                      <Input
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        placeholder="Buscar por TCK-… o asunto"
                        className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                      />
                    </div>
                  </div>

                  {(showBranchFilter || showRequesterFilter) && (
                    <div className="flex flex-wrap gap-2">
                      {showBranchFilter && (
                        <Select value={branchFilter} onValueChange={setBranchFilter}>
                          <SelectTrigger
                            className={cn(TICKET_SELECT_TRIGGER, "h-9 w-full sm:w-48 text-xs")}
                            aria-label="Filtrar por sucursal"
                          >
                            <SelectValue placeholder="Sucursal" />
                          </SelectTrigger>
                          <SelectContent className={TICKET_SELECT_CONTENT}>
                            <SelectItem value="all" className={TICKET_SELECT_ITEM}>
                              Todas las sucursales
                            </SelectItem>
                            {branchOptions.map((branch) => (
                              <SelectItem
                                key={branch.id}
                                value={branch.id}
                                className={TICKET_SELECT_ITEM}
                              >
                                {branch.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}

                      {showRequesterFilter && (
                        <Select value={requesterFilter} onValueChange={setRequesterFilter}>
                          <SelectTrigger
                            className={cn(TICKET_SELECT_TRIGGER, "h-9 w-full sm:w-52 text-xs")}
                            aria-label="Filtrar por solicitante"
                          >
                            <SelectValue placeholder="Solicitante" />
                          </SelectTrigger>
                          <SelectContent className={TICKET_SELECT_CONTENT}>
                            <SelectItem value="all" className={TICKET_SELECT_ITEM}>
                              Todos los solicitantes
                            </SelectItem>
                            {requesterOptions.map((requester) => (
                              <SelectItem
                                key={requester.id}
                                value={requester.id}
                                className={TICKET_SELECT_ITEM}
                              >
                                {requester.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  )}
                </div>

                {ticketsLoading ? (
                  <div className="space-y-2 p-4">
                    {[1, 2, 3, 4].map((i) => (
                      <Skeleton key={i} className="h-16 w-full rounded-xl bg-white/[0.04]" />
                    ))}
                  </div>
                ) : ticketsError ? (
                  <div className="p-6 text-center text-xs text-rose-300">
                    No se pudieron cargar los tickets. Intenta de nuevo más tarde.
                  </div>
                ) : displayedTickets.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <Inbox className="mb-3 h-8 w-8 text-slate-600" />
                    <p className="text-sm font-medium text-slate-200">
                      No hay tickets que coincidan
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Cambia la pestaña, limpia los filtros o crea un nuevo ticket.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-white/[0.06]">
                    {displayedTickets.map((ticket) => {
                      const waiting = isWaitingForResponse(
                        ticket,
                        lastComments?.[ticket.id],
                        currentUserId,
                      );
                      return (
                        <button
                          key={ticket.id}
                          type="button"
                          onClick={() => navigate(`/portal/solicitud/${ticket.id}`)}
                          className="ki-focus-ring group flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.02] sm:items-center"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="font-mono text-[11px] tabular-nums text-slate-500">
                              {ticket.ticket_number}
                            </span>
                            <span className="mt-1 block truncate text-sm font-medium text-slate-100 transition-colors group-hover:text-indigo-100">
                              {getPortalTicketTitle(ticket)}
                            </span>
                            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                              {ticket.ticket_categories?.name && (
                                <span>{ticket.ticket_categories.name}</span>
                              )}
                              {showRequesterFilter && (
                                <span>· {getTicketRequesterName(ticket)}</span>
                              )}
                              {showBranchFilter && (
                                <span>· {getTicketBranchName(ticket)}</span>
                              )}
                              <span>· {formatUpdated(ticket)}</span>
                            </span>
                            <span className="mt-2 flex flex-wrap gap-1.5 sm:hidden">
                              <StatusBadge status={ticket.status} waiting={waiting} />
                            </span>
                          </span>
                          <span className="hidden shrink-0 items-center gap-1.5 sm:flex">
                            <StatusBadge status={ticket.status} waiting={waiting} />
                          </span>
                          <ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-600 transition-colors group-hover:text-slate-300 sm:block" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {remainingTickets > 0 && (
                  <div className="border-t border-white/[0.06] p-3 text-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
                      onClick={() => setVisibleLimit((current) => current + PAGE_SIZE)}
                    >
                      Mostrar más ({remainingTickets} restantes)
                    </Button>
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* Centro de Ayuda compacto */}
        <PortalHelpCenterPreview />
      </div>

      <CreatePortalTicketModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        identity={identity ?? null}
        branches={identity?.branches ?? previewBranches}
        isTestRequest={!identity}
        onCreated={(ticket) => {
          void queryClient.invalidateQueries({ queryKey: ["portal-tickets"] });
          void queryClient.invalidateQueries({ queryKey: ["portal-last-comments"] });
          navigate(`/portal/solicitud/${ticket.id}`);
        }}
      />
    </section>
  );
}

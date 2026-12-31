import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Plus,
  RefreshCw,
  Mail,
  Send,
  FileText,
  BarChart3,
  Search,
  TrendingUp,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { newsletterService } from "@/services/newsletterService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { CreateNewsletterDialog } from "@/components/helpdesk/newsletter/CreateNewsletterDialog";
import { NewsletterCard } from "@/components/helpdesk/newsletter/NewsletterCard";
import { NewsletterAnalytics } from "@/components/helpdesk/newsletter/NewsletterAnalytics";
import { usePaginationState } from "@/hooks/usePaginationState";
import { DataPagination } from "@/components/common/DataPagination";
import { cn } from "@/lib/utils";
import { TICKET_CARD } from "@/components/helpdesk/ticketDarkStyles";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_BUTTON_PRIMARY,
} from "@/components/helpdesk/ticketModalStyles";

const CLEAN_TAB_TRIGGER =
  "flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors focus-visible:ring-[#818CF8] focus-visible:ring-offset-0 data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-50 data-[state=active]:shadow-none sm:flex-none";

const KPI_CARD = "rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";

export default function Newsletters() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [activeTab, setActiveTab] = useState("newsletters");
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "newsletters_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    resetPage();
  }, [debouncedSearch, statusFilter, resetPage]);

  const {
    data: newslettersPage,
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["newsletters", debouncedSearch, statusFilter, page, pageSize],
    queryFn: () =>
      newsletterService.fetchNewslettersPage(
        { search: debouncedSearch, status: statusFilter },
        { page, pageSize },
      ),
    staleTime: 5 * 60 * 1000,
  });

  const { data: overview, refetch: refetchOverview } = useQuery({
    queryKey: ["newsletters-overview"],
    queryFn: newsletterService.fetchNewsletterOverview,
    staleTime: 5 * 60 * 1000,
  });

  const { data: analyticsNewsletters } = useQuery({
    queryKey: ["newsletters", "analytics"],
    queryFn: newsletterService.fetchNewsletters,
    staleTime: 5 * 60 * 1000,
    enabled: activeTab === "analytics",
  });

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  const newsletters = newslettersPage?.data ?? [];
  const totalCount = newslettersPage?.totalCount ?? 0;
  const totalPages = newslettersPage?.totalPages ?? 0;

  const stats = {
    total: overview?.total ?? 0,
    draft: overview?.draft ?? 0,
    sent: overview?.sent ?? 0,
    totalRecipients: overview?.totalRecipients ?? 0,
    totalOpens: overview?.totalOpens ?? 0,
  };

  const avgOpenRate =
    stats.totalRecipients > 0 ? ((stats.totalOpens / stats.totalRecipients) * 100).toFixed(1) : "0";

  const statCards = [
    { label: "Total", value: stats.total, icon: FileText },
    { label: "Borradores", value: stats.draft, icon: FileText },
    { label: "Enviados", value: stats.sent, icon: Send },
    { label: "Destinatarios", value: stats.totalRecipients.toLocaleString(), icon: Users },
    { label: "Tasa Apertura", value: `${avgOpenRate}%`, icon: TrendingUp },
  ];

  const statusTabs = [
    { value: "all", label: "Todos", icon: FileText },
    { value: "draft", label: "Borradores", icon: FileText, count: stats.draft },
    { value: "sent", label: "Enviados", icon: Send, count: stats.sent },
  ];

  const handleRefresh = () => {
    void refetch();
    void refetchOverview();
  };

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Newsletters"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="type-page-title flex items-center gap-2">
            <Mail className="h-6 w-6 text-indigo-400" />
            Newsletters
            <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-400">
              {stats.total} total
            </span>
          </h1>
          <p className="type-meta mt-1">
            Comunicaciones masivas para clientes del helpdesk
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isFetching}
            className={cn(TICKET_BUTTON_OUTLINE, "gap-2 bg-white/[0.04]")}
          >
            <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
            Actualizar
          </Button>
          <Button
            onClick={() => setIsCreateDialogOpen(true)}
            size="lg"
            className={cn(TICKET_BUTTON_PRIMARY, "gap-2")}
          >
            <Plus className="h-4 w-4" />
            Nuevo Newsletter
          </Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5 md:gap-4">
        {statCards.map(({ label, value, icon: Icon }) => (
          <Card key={label} className={KPI_CARD}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {label}
                </p>
                <Icon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-50">
                {value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="inline-flex h-auto w-full flex-wrap items-center gap-1 rounded-full border border-white/[0.06] bg-white/[0.03] p-1 text-slate-400 sm:w-auto">
          <TabsTrigger value="newsletters" className={CLEAN_TAB_TRIGGER}>
            <Mail className="h-4 w-4" />
            <span>Newsletters</span>
          </TabsTrigger>
          <TabsTrigger value="analytics" className={CLEAN_TAB_TRIGGER}>
            <BarChart3 className="h-4 w-4" />
            <span>Analytics</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="newsletters" className="mt-0 space-y-4">
          {/* Filters */}
          <Card className={TICKET_CARD}>
            <CardContent className="p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    placeholder="Buscar por título o asunto..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
                  />
                </div>
                <div
                  role="tablist"
                  aria-label="Filtrar newsletters por estado"
                  className="inline-flex h-9 shrink-0 items-center self-start rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5 sm:self-auto"
                >
                  {statusTabs.map(({ value, label, icon: Icon, count }) => {
                    const active = statusFilter === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setStatusFilter(value)}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 focus-visible:ring-offset-0",
                          active
                            ? "border-indigo-500/30 bg-indigo-500/15 text-indigo-300"
                            : "border-transparent text-slate-400 hover:text-slate-200",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                        {typeof count === "number" && (
                          <span
                            className={cn(
                              "text-[11px] tabular-nums",
                              active ? "text-indigo-300/80" : "text-slate-500",
                            )}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Newsletter list */}
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="h-52 w-full rounded-xl bg-white/[0.04]" />
              ))}
            </div>
          ) : newsletters.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {newsletters.map((newsletter) => (
                <NewsletterCard key={newsletter.id} newsletter={newsletter} onRefresh={handleRefresh} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-12 text-center">
              <Mail className="mb-4 h-10 w-10 text-slate-500" />
              <h3 className="text-sm font-medium text-slate-200">No hay newsletters</h3>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Crea tu primer newsletter para comenzar a comunicarte con tus clientes de forma
                masiva
              </p>
              <Button
                onClick={() => setIsCreateDialogOpen(true)}
                className={cn(TICKET_BUTTON_PRIMARY, "mt-4 gap-2")}
              >
                <Plus className="h-4 w-4" />
                Crear Newsletter
              </Button>
            </div>
          )}

          {!isLoading && totalCount > 0 && (
            <Card className={TICKET_CARD}>
              <CardContent className="p-4">
                <DataPagination
                  currentPage={page}
                  totalPages={totalPages}
                  totalCount={totalCount}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                  itemLabel="newsletters"
                />
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="analytics" className="mt-0">
          <NewsletterAnalytics newsletters={analyticsNewsletters || []} />
        </TabsContent>
      </Tabs>

      <CreateNewsletterDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        categories={categories || []}
        onCreated={handleRefresh}
      />
    </section>
  );
}

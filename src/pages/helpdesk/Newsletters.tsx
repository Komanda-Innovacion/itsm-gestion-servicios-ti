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
  Sparkles,
  TrendingUp,
  Users,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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

  const handleRefresh = () => {
    void refetch();
    void refetchOverview();
  };

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-6">
      {/* Hero Header */}
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary/10 via-primary/5 to-background border p-6 md:p-8">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-primary/10 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2" />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="hidden md:flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Mail className="h-7 w-7" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Newsletters</h1>
                <Badge variant="secondary" className="hidden sm:flex gap-1">
                  <Sparkles className="h-3 w-3" />
                  {stats.total} total
                </Badge>
              </div>
              <p className="text-muted-foreground mt-1">
                Comunicaciones masivas para clientes del helpdesk
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              className="bg-background/50 backdrop-blur-sm"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Actualizar
            </Button>
            <Button onClick={() => setIsCreateDialogOpen(true)} className="shadow-lg">
              <Plus className="h-4 w-4 mr-2" />
              Nuevo Newsletter
            </Button>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4">
        <Card className="group hover:shadow-md transition-shadow duration-300 border-l-4 border-l-slate-400">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Total
                </p>
                <p className="text-2xl md:text-3xl font-bold mt-1">{stats.total}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                <FileText className="h-5 w-5 text-slate-600 dark:text-slate-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow duration-300 border-l-4 border-l-amber-400">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Borradores
                </p>
                <p className="text-2xl md:text-3xl font-bold mt-1">{stats.draft}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <FileText className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow duration-300 border-l-4 border-l-emerald-400">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Enviados
                </p>
                <p className="text-2xl md:text-3xl font-bold mt-1">{stats.sent}</p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Send className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow duration-300 border-l-4 border-l-blue-400">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Destinatarios
                </p>
                <p className="text-2xl md:text-3xl font-bold mt-1">
                  {stats.totalRecipients.toLocaleString()}
                </p>
              </div>
              <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="group hover:shadow-md transition-shadow duration-300 border-l-4 border-l-violet-400">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Tasa Apertura
                </p>
                <div className="flex items-baseline gap-1 mt-1">
                  <p className="text-2xl md:text-3xl font-bold">{avgOpenRate}</p>
                  <span className="text-sm text-muted-foreground">%</span>
                </div>
              </div>
              <div className="h-10 w-10 rounded-lg bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <TrendingUp className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="newsletters" className="gap-2 data-[state=active]:shadow-sm">
            <Mail className="h-4 w-4" />
            <span className="hidden sm:inline">Newsletters</span>
          </TabsTrigger>
          <TabsTrigger value="analytics" className="gap-2 data-[state=active]:shadow-sm">
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Analytics</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="newsletters" className="space-y-4 mt-4">
          {/* Filters */}
          <Card className="border-dashed">
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por título o asunto..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 bg-background"
                  />
                </div>
                <div className="flex gap-2 flex-wrap">
                  {[
                    { value: "all", label: "Todos", icon: FileText },
                    { value: "draft", label: "Borradores", icon: FileText },
                    { value: "sent", label: "Enviados", icon: Send },
                  ].map(({ value, label, icon: Icon }) => (
                    <Button
                      key={value}
                      variant={statusFilter === value ? "default" : "outline"}
                      size="sm"
                      onClick={() => setStatusFilter(value)}
                      className="gap-2"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                      {value !== "all" && (
                        <Badge
                          variant={statusFilter === value ? "secondary" : "outline"}
                          className="ml-1 h-5 px-1.5"
                        >
                          {value === "draft" ? stats.draft : stats.sent}
                        </Badge>
                      )}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Newsletter List */}
          {isLoading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Card key={i} className="overflow-hidden">
                  <div className="h-2 bg-gradient-to-r from-primary/20 to-primary/5" />
                  <CardContent className="p-5 space-y-3">
                    <div className="flex justify-between items-start">
                      <Skeleton className="h-5 w-3/4" />
                      <Skeleton className="h-8 w-8 rounded-md" />
                    </div>
                    <Skeleton className="h-4 w-full" />
                    <div className="flex gap-2">
                      <Skeleton className="h-6 w-20 rounded-full" />
                      <Skeleton className="h-6 w-24 rounded-full" />
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2">
                      <Skeleton className="h-16 rounded-lg" />
                      <Skeleton className="h-16 rounded-lg" />
                      <Skeleton className="h-16 rounded-lg" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : newsletters.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {newsletters.map((newsletter) => (
                <NewsletterCard key={newsletter.id} newsletter={newsletter} onRefresh={handleRefresh} />
              ))}
            </div>
          ) : (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-16">
                <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center mb-6">
                  <Mail className="h-10 w-10 text-primary/60" />
                </div>
                <h3 className="text-xl font-semibold mb-2">No hay newsletters</h3>
                <p className="text-muted-foreground text-center mb-6 max-w-sm">
                  Crea tu primer newsletter para comenzar a comunicarte con tus clientes de forma
                  masiva
                </p>
                <Button onClick={() => setIsCreateDialogOpen(true)} size="lg" className="shadow-lg">
                  <Plus className="h-4 w-4 mr-2" />
                  Crear Newsletter
                </Button>
              </CardContent>
            </Card>
          )}

          {!isLoading && totalCount > 0 && (
            <Card>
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

        <TabsContent value="analytics" className="mt-4">
          <NewsletterAnalytics newsletters={analyticsNewsletters || []} />
        </TabsContent>
      </Tabs>

      <CreateNewsletterDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        categories={categories || []}
        onCreated={handleRefresh}
      />
    </div>
  );
}

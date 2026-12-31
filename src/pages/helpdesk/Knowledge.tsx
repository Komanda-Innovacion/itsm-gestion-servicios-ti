import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { KnowledgeArticleCard } from "@/components/helpdesk/KnowledgeArticleCard";
import { CreateArticleDialog } from "@/components/helpdesk/CreateArticleDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/common/DataPagination";
import { usePaginationState } from "@/hooks/usePaginationState";
import { cn } from "@/lib/utils";
import {
  TICKET_BUTTON_PRIMARY,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
} from "@/components/helpdesk/ticketModalStyles";

type StatusFilter = "all" | "published" | "draft";

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "published", label: "Publicados" },
  { value: "draft", label: "Borradores" },
];

export default function Knowledge() {
  const { isAdmin } = useAuth();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "knowledge_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    resetPage();
  }, [debouncedSearch, selectedCategory, statusFilter, resetPage]);

  const {
    data: articlesPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: [
      "knowledge-articles",
      debouncedSearch,
      selectedCategory,
      statusFilter,
      page,
      pageSize,
      isAdmin,
    ],
    queryFn: () =>
      knowledgeArticleService.fetchArticlesPage(
        {
          publishedOnly: !isAdmin,
          status: statusFilter,
          search: debouncedSearch,
          categoryId: selectedCategory,
        },
        { page, pageSize },
      ),
  });

  const { data: overview, refetch: refetchOverview } = useQuery({
    queryKey: ["knowledge-articles-overview", isAdmin],
    queryFn: () => knowledgeArticleService.fetchArticlesOverview({ publishedOnly: !isAdmin }),
  });

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
  });

  const articles = articlesPage?.data ?? [];
  const totalCount = articlesPage?.totalCount ?? 0;
  const totalPages = articlesPage?.totalPages ?? 0;

  // Stats
  const totalArticles = overview?.total ?? 0;
  const publishedCount = overview?.published ?? 0;
  const totalViews = overview?.totalViews ?? 0;

  const statCards = [
    { label: "Artículos", value: totalArticles },
    { label: "Publicados", value: publishedCount },
    { label: "Vistas totales", value: totalViews },
  ];

  const hasFilters = Boolean(searchTerm) || selectedCategory !== null || statusFilter !== "all";

  const handleRefresh = () => {
    void refetch();
    void refetchOverview();
  };

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Base de conocimiento"
    >
      {/* Header with stats */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="type-page-title flex items-center gap-2">
              <BookOpen className="h-6 w-6 text-indigo-400" />
              Base de conocimiento
            </h1>
            <p className="type-meta mt-1">
              Artículos y guías para resolver problemas comunes
            </p>
          </div>
          {isAdmin && (
            <Button
              onClick={() => setIsCreateDialogOpen(true)}
              size="lg"
              className={cn(TICKET_BUTTON_PRIMARY, "w-full shrink-0 gap-2 sm:w-auto")}
            >
              <Plus className="h-4 w-4" />
              Nuevo Artículo
            </Button>
          )}
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {statCards.map((stat) => (
            <Card
              key={stat.label}
              className="rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none"
            >
              <CardContent className="p-4">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {stat.label}
                </p>
                <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-50">
                  {stat.value}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Search and filters */}
      <Card className="border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
        <CardContent className="p-3">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                placeholder="Buscar artículos por título o contenido..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
              />
            </div>

            {isAdmin && (
              <div
                role="tablist"
                aria-label="Filtrar artículos por estado"
                className="inline-flex h-9 shrink-0 items-center self-start rounded-lg border border-white/[0.08] bg-white/[0.03] p-0.5 lg:self-auto"
              >
                {STATUS_TABS.map((tab) => {
                  const active = statusFilter === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStatusFilter(tab.value)}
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
            )}

            <Select
              value={selectedCategory ?? "all"}
              onValueChange={(value) => setSelectedCategory(value === "all" ? null : value)}
            >
              <SelectTrigger
                className={cn(TICKET_SELECT_TRIGGER, "h-9 w-full shrink-0 lg:w-52")}
                aria-label="Filtrar por categoría"
              >
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent className={TICKET_SELECT_CONTENT}>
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
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: category.color || "#64748b" }}
                      />
                      {category.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Articles grid */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-52 w-full rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-12 text-center">
          <BookOpen className="mb-4 h-10 w-10 text-slate-500" />
          <h3 className="text-sm font-medium text-slate-200">No hay artículos</h3>
          <p className="mt-1 text-xs text-slate-400">
            {hasFilters
              ? "No se encontraron artículos con los filtros seleccionados"
              : "Aún no hay artículos en la base de conocimiento"}
          </p>
          {isAdmin && !hasFilters && (
            <Button
              onClick={() => setIsCreateDialogOpen(true)}
              className={cn(TICKET_BUTTON_PRIMARY, "mt-4 gap-2")}
            >
              <Plus className="h-4 w-4" />
              Crear primer artículo
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <KnowledgeArticleCard key={article.id} article={article} onArticleUpdated={handleRefresh} />
          ))}
        </div>
      )}

      {!isLoading && totalCount > 0 && (
        <Card className="border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
          <CardContent className="p-4">
            <DataPagination
              currentPage={page}
              totalPages={totalPages}
              totalCount={totalCount}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="artículos"
            />
          </CardContent>
        </Card>
      )}

      {isAdmin && (
        <CreateArticleDialog
          open={isCreateDialogOpen}
          onOpenChange={setIsCreateDialogOpen}
          onArticleCreated={handleRefresh}
        />
      )}
    </section>
  );
}

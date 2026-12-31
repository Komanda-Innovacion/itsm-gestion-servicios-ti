import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Newspaper, Search, RefreshCw, Megaphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { helpdeskNewsService } from "@/services/helpdeskNewsService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { NewsCard } from "@/components/helpdesk/NewsCard";
import { CreateNewsDialog } from "@/components/helpdesk/CreateNewsDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataPagination } from "@/components/common/DataPagination";
import { usePaginationState } from "@/hooks/usePaginationState";
import { cn } from "@/lib/utils";
import {
  TICKET_BUTTON_PRIMARY,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
} from "@/components/helpdesk/ticketModalStyles";

export default function News() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "news_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    resetPage();
  }, [debouncedSearch, selectedCategory, resetPage]);

  const {
    data: newsPage,
    isLoading,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["helpdesk-news", debouncedSearch, selectedCategory, page, pageSize],
    queryFn: () =>
      helpdeskNewsService.fetchNewsPage(
        { search: debouncedSearch, categoryId: selectedCategory },
        { page, pageSize },
      ),
  });

  const { data: categories } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: ticketCategoryService.fetchCategories,
  });

  const news = newsPage?.data ?? [];
  const totalCount = newsPage?.totalCount ?? 0;
  const totalPages = newsPage?.totalPages ?? 0;

  const clearFilters = () => {
    setSearchTerm("");
    setSelectedCategory(null);
  };

  const hasActiveFilters = Boolean(searchTerm.trim()) || selectedCategory !== null;

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Noticias del equipo"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="type-page-title flex items-center gap-2">
            <Newspaper className="h-6 w-6 text-indigo-400" />
            Noticias del equipo
          </h1>
          <p className="type-meta mt-1">
            Comunicados y novedades importantes para el equipo de soporte
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Actualizar noticias"
                onClick={() => refetch()}
                disabled={isFetching}
                className="h-9 w-9 border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-slate-100"
              >
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Actualizar</TooltipContent>
          </Tooltip>
          <Button
            onClick={() => setIsCreateDialogOpen(true)}
            size="lg"
            className={cn(TICKET_BUTTON_PRIMARY, "gap-2")}
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Nueva Noticia</span>
            <span className="sm:hidden">Nueva</span>
          </Button>
        </div>
      </div>

      {/* Search and category filter */}
      <Card className="border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none">
        <CardContent className="p-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                placeholder="Buscar noticias..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
              />
            </div>

            <Select
              value={selectedCategory ?? "all"}
              onValueChange={(value) => setSelectedCategory(value === "all" ? null : value)}
            >
              <SelectTrigger
                className={cn(TICKET_SELECT_TRIGGER, "h-9 w-full shrink-0 sm:w-52")}
                aria-label="Filtrar por categoría"
              >
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent className={TICKET_SELECT_CONTENT}>
                <SelectItem value="all" className={TICKET_SELECT_ITEM}>
                  <span className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-slate-500" />
                    Todas las categorías
                  </span>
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

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="h-9 shrink-0 gap-1.5 px-2.5 text-xs text-slate-400 hover:bg-white/[0.06] hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-52 w-full rounded-xl bg-white/[0.04]" />
          ))}
        </div>
      ) : news.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {news.map((item, index) => (
            <div
              key={item.id}
              className="animate-fade-in"
              style={{ animationDelay: `${index * 50}ms` }}
            >
              <NewsCard news={item} onNewsUpdated={refetch} />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-12 text-center">
          <Megaphone className="mb-4 h-10 w-10 text-slate-500" />
          {hasActiveFilters ? (
            <>
              <h3 className="text-sm font-medium text-slate-200">No se encontraron resultados</h3>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                No hay noticias que coincidan con los filtros aplicados.
              </p>
              <Button
                variant="outline"
                className="mt-4 border-white/[0.08] bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-slate-100"
                onClick={clearFilters}
              >
                Limpiar filtros
              </Button>
            </>
          ) : (
            <>
              <h3 className="text-sm font-medium text-slate-200">No hay noticias todavía</h3>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Crea la primera noticia para mantener al equipo informado sobre novedades
                importantes.
              </p>
              <Button
                className={cn(TICKET_BUTTON_PRIMARY, "mt-4 gap-2")}
                onClick={() => setIsCreateDialogOpen(true)}
              >
                <Plus className="h-4 w-4" />
                Crear primera noticia
              </Button>
            </>
          )}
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
              itemLabel="noticias"
            />
          </CardContent>
        </Card>
      )}

      <CreateNewsDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        onNewsCreated={refetch}
      />
    </section>
  );
}

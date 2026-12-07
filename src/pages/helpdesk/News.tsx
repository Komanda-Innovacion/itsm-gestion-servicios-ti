import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Newspaper, Search, RefreshCw, Megaphone, Tag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { helpdeskNewsService } from "@/services/helpdeskNewsService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { NewsCard } from "@/components/helpdesk/NewsCard";
import { CreateNewsDialog } from "@/components/helpdesk/CreateNewsDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { DataPagination } from "@/components/common/DataPagination";
import { usePaginationState } from "@/hooks/usePaginationState";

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

  const hasActiveFilters = searchTerm || selectedCategory;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="hidden sm:flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Newspaper className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl md:text-3xl font-bold">Noticias del Equipo</h1>
              {totalCount > 0 && (
                <Badge variant="secondary" className="hidden sm:inline-flex">
                  {totalCount} {totalCount === 1 ? "noticia" : "noticias"}
                </Badge>
              )}
            </div>
            <p className="text-sm md:text-base text-muted-foreground mt-1">
              Comunicados y novedades importantes para el equipo de soporte
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" onClick={() => refetch()} disabled={isFetching}>
                <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Actualizar</TooltipContent>
          </Tooltip>
          <Button onClick={() => setIsCreateDialogOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Nueva Noticia</span>
            <span className="sm:hidden">Nueva</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar noticias..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>

          {/* Clear filters button */}
          {hasActiveFilters && (
            <Button variant="ghost" onClick={clearFilters} className="gap-2">
              <X className="h-4 w-4" />
              Limpiar filtros
            </Button>
          )}
        </div>

        {/* Category filters */}
        {categories && categories.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Badge
              variant={selectedCategory === null ? "default" : "outline"}
              className="cursor-pointer hover:bg-primary/90"
              onClick={() => setSelectedCategory(null)}
            >
              Todas
            </Badge>
            {categories.map((category) => (
              <Badge
                key={category.id}
                variant={selectedCategory === category.id ? "default" : "outline"}
                className="cursor-pointer gap-1"
                style={
                  selectedCategory === category.id
                    ? {
                        backgroundColor: category.color,
                        borderColor: category.color,
                      }
                    : {
                        borderColor: category.color,
                        color: category.color,
                      }
                }
                onClick={() =>
                  setSelectedCategory(selectedCategory === category.id ? null : category.id)
                }
              >
                <Tag className="h-3 w-3" />
                {category.name}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="overflow-hidden">
              <CardContent className="p-0">
                <Skeleton className="h-3 w-full" />
                <div className="p-5 space-y-4">
                  <Skeleton className="h-5 w-20" />
                  <Skeleton className="h-6 w-3/4" />
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                  <div className="flex justify-between items-center pt-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-6 w-6 rounded-full" />
                      <Skeleton className="h-4 w-24" />
                    </div>
                    <Skeleton className="h-4 w-16" />
                  </div>
                </div>
              </CardContent>
            </Card>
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
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
              <Megaphone className="h-8 w-8 text-muted-foreground" />
            </div>
            {hasActiveFilters ? (
              <>
                <h3 className="text-lg font-semibold mb-1">No se encontraron resultados</h3>
                <p className="text-muted-foreground text-sm max-w-sm">
                  No hay noticias que coincidan con los filtros aplicados.
                </p>
                <Button variant="outline" className="mt-4" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              </>
            ) : (
              <>
                <h3 className="text-lg font-semibold mb-1">No hay noticias todavía</h3>
                <p className="text-muted-foreground text-sm max-w-sm">
                  Crea la primera noticia para mantener al equipo informado sobre novedades
                  importantes.
                </p>
                <Button className="mt-4 gap-2" onClick={() => setIsCreateDialogOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Crear primera noticia
                </Button>
              </>
            )}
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
    </div>
  );
}

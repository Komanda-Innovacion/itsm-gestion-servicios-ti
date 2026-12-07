import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, Search, BookOpen, Eye, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { knowledgeArticleService } from "@/services/knowledgeArticleService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { KnowledgeArticleCard } from "@/components/helpdesk/KnowledgeArticleCard";
import { CreateArticleDialog } from "@/components/helpdesk/CreateArticleDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { DataPagination } from "@/components/common/DataPagination";
import { usePaginationState } from "@/hooks/usePaginationState";
import { cn } from "@/lib/utils";

export default function Knowledge() {
  const { isAdmin } = useAuth();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const { page, pageSize, setPage, setPageSize, resetPage } = usePaginationState({
    storageKey: "knowledge_page_size",
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    resetPage();
  }, [debouncedSearch, selectedCategory, resetPage]);

  const {
    data: articlesPage,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["knowledge-articles", debouncedSearch, selectedCategory, page, pageSize, isAdmin],
    queryFn: () =>
      knowledgeArticleService.fetchArticlesPage(
        {
          publishedOnly: !isAdmin,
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

  const handleRefresh = () => {
    void refetch();
    void refetchOverview();
  };

  return (
    <div className="space-y-6">
      {/* Header with stats */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-2">
              <BookOpen className="h-7 w-7 text-primary" />
              Base de Conocimiento
            </h1>
            <p className="text-sm md:text-base text-muted-foreground mt-1">
              Artículos y guías para resolver problemas comunes
            </p>
          </div>
          {isAdmin && (
            <Button
              onClick={() => setIsCreateDialogOpen(true)}
              size="lg"
              className="w-full sm:w-auto"
            >
              <Plus className="mr-2 h-4 w-4" />
              Nuevo Artículo
            </Button>
          )}
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-3 gap-3">
          <Card className="bg-primary/5 border-primary/20">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <FileText className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalArticles}</p>
                <p className="text-xs text-muted-foreground">Artículos</p>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-green-500/5 border-green-500/20">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-green-500/10">
                <BookOpen className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{publishedCount}</p>
                <p className="text-xs text-muted-foreground">Publicados</p>
              </div>
            </CardContent>
          </Card>
          <Card className="bg-blue-500/5 border-blue-500/20">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="p-2 rounded-lg bg-blue-500/10">
                <Eye className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalViews}</p>
                <p className="text-xs text-muted-foreground">Vistas totales</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Search and filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar artículos por título o contenido..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 h-11"
          />
        </div>

        {/* Category filters */}
        <div className="flex flex-wrap gap-2">
          <Badge
            variant={selectedCategory === null ? "default" : "outline"}
            className="cursor-pointer hover:bg-primary/80 transition-colors"
            onClick={() => setSelectedCategory(null)}
          >
            Todas
          </Badge>
          {categories?.map((category) => (
            <Badge
              key={category.id}
              variant="outline"
              className={cn(
                "cursor-pointer transition-[background-color,color,box-shadow]",
                selectedCategory === category.id ? "ring-2 ring-offset-1" : "hover:opacity-80",
              )}
              style={{
                backgroundColor: selectedCategory === category.id ? category.color : "transparent",
                borderColor: category.color,
                color: selectedCategory === category.id ? "white" : category.color,
              }}
              onClick={() => setSelectedCategory(category.id)}
            >
              {category.name}
            </Badge>
          ))}
        </div>
      </div>

      {/* Articles grid */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-52 w-full rounded-xl" />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <BookOpen className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-medium">No hay artículos</h3>
            <p className="text-sm text-muted-foreground mt-1">
              {searchTerm || selectedCategory
                ? "No se encontraron artículos con los filtros seleccionados"
                : "Aún no hay artículos en la base de conocimiento"}
            </p>
            {isAdmin && !searchTerm && !selectedCategory && (
              <Button onClick={() => setIsCreateDialogOpen(true)} className="mt-4">
                <Plus className="mr-2 h-4 w-4" />
                Crear primer artículo
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <KnowledgeArticleCard key={article.id} article={article} onArticleUpdated={handleRefresh} />
          ))}
        </div>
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
    </div>
  );
}

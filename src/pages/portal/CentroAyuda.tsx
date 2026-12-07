import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  BookOpen,
  ThumbsUp,
  ThumbsDown,
  Eye,
  CalendarDays,
  Building2,
  ArrowLeft,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { portalService } from "@/services/portalService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { usePortalIdentity } from "@/hooks/usePortalIdentity";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { PortalArticle } from "@/types/portal";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function CentroAyuda() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { categoria } = useParams<{ categoria?: string }>();
  const { data: identity } = usePortalIdentity();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [openArticle, setOpenArticle] = useState<PortalArticle | null>(null);

  // Parámetro ?q= desde el inicio
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const q = params.get("q");
    if (q) setSearch(q);
  }, [location.search]);

  // Categoría desde ruta /portal/centro-ayuda/categoria/:categoria
  useEffect(() => {
    if (categoria) {
      setSelectedCategory(decodeURIComponent(categoria));
    }
  }, [categoria]);

  const { data: articles = [], isLoading } = useQuery({
    queryKey: ["portal-articles", search],
    queryFn: () => portalService.fetchPublicArticles(search.trim() || undefined),
    staleTime: 2 * 60 * 1000,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    staleTime: 5 * 60 * 1000,
  });

  const visible = useMemo(() => {
    return selectedCategory
      ? articles.filter((a) => a.ticket_categories?.name === selectedCategory)
      : articles;
  }, [articles, selectedCategory]);

  const registerView = useCallback(async (article: PortalArticle) => {
    setOpenArticle(article);
    try {
      await portalService.registerArticleView(article.id);
    } catch {
      /* vista con propósito estadístico: error silencioso */
    }
  }, []);

  const feedback = useMutation({
    mutationFn: async ({ articleId, util }: { articleId: string; util: boolean }) => {
      await portalService.submitArticleFeedback(articleId, util);
    },
    onSuccess: (_d, { util }) => {
      toast.success(
        util
          ? "Gracias por tu valoración. Nos ayuda a mejorar el contenido."
          : "Gracias. Buscaremos mejorar este artículo.",
      );
      queryClient.invalidateQueries({ queryKey: ["portal-user-feedback"] });
    },
    onError: () => toast.error("No se pudo registrar tu valoración"),
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="space-y-1">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/portal")}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Portal de Soporte
        </Button>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <BookOpen className="h-6 w-6 text-primary" />
          Centro de Ayuda
        </h1>
        <p className="text-sm text-muted-foreground">
          Guías y artículos publicados por el equipo de TI
        </p>
      </div>

      {/* Buscador */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por texto, o palabras clave…"
            className="pl-9"
          />
        </div>
      </div>

      {/* Filtro por categoría */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant={selectedCategory === null ? "default" : "outline"}
          size="sm"
          onClick={() => setSelectedCategory(null)}
        >
          Todas
        </Button>
        {categories.map((cat) => (
          <Button
            key={cat.id}
            variant={selectedCategory === cat.name ? "default" : "outline"}
            size="sm"
            onClick={() => setSelectedCategory(selectedCategory === cat.name ? null : cat.name)}
            aria-pressed={selectedCategory === cat.name}
          >
            <span className="h-2 w-2 rounded-full mr-1.5" style={{ backgroundColor: cat.color }} />
            {cat.name}
          </Button>
        ))}
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground text-center">
            No hay artículos que coincidan con tu búsqueda.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visible.map((a) => (
            <Card
              key={a.id}
              className="cursor-pointer hover:border-primary/40 hover:bg-muted/30 transition-colors"
              onClick={() => registerView(a)}
            >
              <CardContent className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-sm">{a.title}</p>
                  {a.ticket_categories && (
                    <Badge
                      variant="outline"
                      className="shrink-0 text-[10px]"
                      style={{ borderColor: a.ticket_categories.color }}
                    >
                      {a.ticket_categories.name}
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground line-clamp-2">
                  {a.content?.replace(/[#*_>`]/g, "").slice(0, 180)}
                </p>
                <p className="text-[11px] text-muted-foreground flex items-center gap-3">
                  <span className="flex items-center gap-1">
                    <Eye className="h-3 w-3" />
                    {a.views ?? 0}
                  </span>
                  {a.ultima_revision ? (
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" />
                      Revisado {format(new Date(a.ultima_revision), "dd MMM yyyy", { locale: es })}
                    </span>
                  ) : null}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Detalle del artículo */}
      <Dialog open={Boolean(openArticle)} onOpenChange={(o) => !o && setOpenArticle(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {openArticle && (
            <>
              <DialogHeader>
                <DialogTitle className="text-lg">{openArticle.title}</DialogTitle>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  {openArticle.ticket_categories && (
                    <Badge variant="outline" className="text-[10px]">
                      {openArticle.ticket_categories.name}
                    </Badge>
                  )}
                  <span className="flex items-center gap-1">
                    <Eye className="h-3 w-3" /> {openArticle.views ?? 0}
                  </span>
                  {openArticle.fecha_publicacion && (
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" />
                      Publicado{" "}
                      {format(new Date(openArticle.fecha_publicacion), "dd MMM yyyy", {
                        locale: es,
                      })}
                    </span>
                  )}
                  {openArticle.ultima_revision && (
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" />
                      Última revisión{" "}
                      {format(new Date(openArticle.ultima_revision), "dd MMM yyyy", { locale: es })}
                    </span>
                  )}
                  {openArticle.author_id && (
                    <span className="flex items-center gap-1">
                      <Building2 className="h-3 w-3" />
                      {openArticle.profiles?.full_name || "Equipo de TI"}
                    </span>
                  )}
                </div>
              </DialogHeader>

              <div className="prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {openArticle.content ?? ""}
                </ReactMarkdown>
              </div>

              {/* Valoraciones */}
              <div className="border-t pt-3 flex items-center gap-3">
                <span className="text-sm text-muted-foreground">
                  ¿Te resultó útil este artículo?
                </span>
                <div className="flex gap-2 ml-auto">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={feedback.isPending}
                    onClick={() => feedback.mutate({ articleId: openArticle.id, util: true })}
                    className={cn("h-8")}
                  >
                    <ThumbsUp className="h-3.5 w-3.5 mr-1" /> Sí
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={feedback.isPending}
                    onClick={() => feedback.mutate({ articleId: openArticle.id, util: false })}
                    className={cn("h-8")}
                  >
                    <ThumbsDown className="h-3.5 w-3.5 mr-1" /> No
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

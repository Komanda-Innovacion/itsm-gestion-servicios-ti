import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarDays,
  Eye,
  Search,
  ThumbsDown,
  ThumbsUp,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { portalService } from "@/services/portalService";
import { ticketCategoryService } from "@/services/ticketCategoryService";
import { toast } from "sonner";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import type { PortalArticle } from "@/types/portal";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  TICKET_BUTTON_OUTLINE,
  TICKET_SELECT_CONTENT,
  TICKET_SELECT_ITEM,
  TICKET_SELECT_TRIGGER,
} from "@/components/helpdesk/ticketModalStyles";
import "@/components/intelligence-dashboard/intelligence.css";

export default function CentroAyuda() {
  const navigate = useNavigate();
  const location = useLocation();
  const { categoria } = useParams<{ categoria?: string }>();

  const [search, setSearch] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [openArticle, setOpenArticle] = useState<PortalArticle | null>(null);

  // Parámetro ?q= desde el inicio o búsqueda
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const q = params.get("q");
    if (q) setSearch(q);
  }, [location.search]);

  const { data: categories = [] } = useQuery({
    queryKey: ["ticket-categories"],
    queryFn: () => ticketCategoryService.fetchCategories(),
    staleTime: 5 * 60 * 1000,
  });

  // Categoría desde ruta /portal/centro-ayuda/categoria/:categoria
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("categoria")) {
      const byId = categories.find((cat) => cat.id === params.get("categoria"));
      if (byId) setSelectedCategoryId(byId.id);
      return;
    }
    if (!categoria) {
      setSelectedCategoryId("all");
      return;
    }
    const decoded = decodeURIComponent(categoria);
    const match = categories.find((cat) => cat.name === decoded);
    if (match) setSelectedCategoryId(match.id);
  }, [categoria, categories, location.search]);

  const { data: articles = [], isLoading } = useQuery({
    queryKey: ["portal-articles", search],
    queryFn: () => portalService.fetchPublicArticles(search.trim() || undefined),
    staleTime: 2 * 60 * 1000,
  });

  const selectedCategoryName = useMemo(
    () => categories.find((cat) => cat.id === selectedCategoryId)?.name ?? null,
    [categories, selectedCategoryId],
  );

  const visible = useMemo(() => {
    if (selectedCategoryId === "all") return articles;
    return articles.filter(
      (article) =>
        article.ticket_categories?.id === selectedCategoryId ||
        (selectedCategoryName && article.ticket_categories?.name === selectedCategoryName),
    );
  }, [articles, selectedCategoryId, selectedCategoryName]);

  const registerView = useCallback(async (article: PortalArticle) => {
    setOpenArticle(article);
    try {
      await portalService.registerArticleView(article.id);
    } catch {
      /* vista con propósito estadístico: error silencioso */
    }
  }, []);

  // Apertura directa desde el inicio: /portal/centro-ayuda?articulo=<id>
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const articleId = params.get("articulo");
    if (!articleId || openArticle) return;
    const match = articles.find((article) => article.id === articleId);
    if (match) void registerView(match);
  }, [location.search, articles, openArticle, registerView]);

  const feedback = useMutation({
    mutationFn: async ({ articleId, util }: { articleId: string; util: boolean }) => {
      await portalService.submitArticleFeedback(articleId, util);
    },
    onSuccess: (_data, { util }) => {
      toast.success(
        util
          ? "Gracias por tu valoración. Nos ayuda a mejorar el contenido."
          : "Gracias. Buscaremos mejorar este artículo.",
      );
    },
    onError: () => toast.error("No se pudo registrar tu valoración"),
  });

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Centro de Ayuda"
    >
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="space-y-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-ml-2 h-8 gap-1.5 px-2.5 text-xs font-medium text-slate-300 hover:bg-white/[0.05] hover:text-slate-100"
            onClick={() => navigate("/portal")}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Portal de Soporte
          </Button>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-50">
            <BookOpen className="h-6 w-6 text-indigo-400" />
            Centro de ayuda
          </h1>
          <p className="text-xs text-slate-400">
            Guías y artículos publicados por el equipo de TI
          </p>
        </div>

        {/* Buscador + selector de categoría */}
        <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-3 text-slate-100 shadow-none">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por texto o palabras clave…"
                className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
              />
            </div>

            <Select value={selectedCategoryId} onValueChange={setSelectedCategoryId}>
              <SelectTrigger
                className={cn(TICKET_SELECT_TRIGGER, "h-9 w-full shrink-0 sm:w-56")}
                aria-label="Filtrar por categoría"
              >
                <SelectValue placeholder="Categoría" />
              </SelectTrigger>
              <SelectContent className={TICKET_SELECT_CONTENT}>
                <SelectItem value="all" className={TICKET_SELECT_ITEM}>
                  Todas las categorías
                </SelectItem>
                {categories.map((category) => (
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
        </div>

        {/* Lista */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-32 w-full rounded-2xl bg-white/[0.04]" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/[0.08] px-4 py-12 text-center">
            <BookOpen className="mb-3 h-8 w-8 text-slate-600" />
            <p className="text-sm font-medium text-slate-200">
              No hay artículos que coincidan con tu búsqueda
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Prueba con otras palabras o selecciona otra categoría.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {visible.map((article) => (
              <button
                key={article.id}
                type="button"
                onClick={() => registerView(article)}
                className="ki-focus-ring group flex h-full flex-col rounded-2xl border border-white/[0.06] bg-[#131722] p-4 text-left text-slate-100 shadow-none transition-colors hover:border-indigo-500/30 hover:bg-[#151A26]"
              >
                <div className="flex w-full items-start justify-between gap-2">
                  <span className="min-w-0 text-sm font-medium text-slate-100 transition-colors group-hover:text-indigo-100">
                    {article.title}
                  </span>
                  {article.ticket_categories && (
                    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-slate-300">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: article.ticket_categories.color || "#64748b" }}
                      />
                      {article.ticket_categories.name}
                    </span>
                  )}
                </div>
                <span className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-400">
                  {article.content?.replace(/[#*_>`]/g, "").slice(0, 180)}
                </span>
                <span className="mt-3 flex w-full items-center gap-3 text-[11px] tabular-nums text-slate-500">
                  <span className="flex items-center gap-1">
                    <Eye className="h-3 w-3" />
                    {article.views ?? 0}
                  </span>
                  {article.ultima_revision ? (
                    <span className="flex items-center gap-1">
                      <CalendarDays className="h-3 w-3" />
                      Revisado{" "}
                      {format(new Date(article.ultima_revision), "dd MMM yyyy", { locale: es })}
                    </span>
                  ) : null}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Detalle del artículo */}
      <Dialog open={Boolean(openArticle)} onOpenChange={(open) => !open && setOpenArticle(null)}>
        <DialogContent className="ki-portal max-h-[85vh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl border border-white/[0.08] bg-[#131722] p-6 text-slate-100 shadow-2xl shadow-black/60 [&>button]:text-slate-400 [&>button:hover]:text-slate-100">
          {openArticle && (
            <>
              <DialogHeader className="space-y-2 text-left">
                <DialogTitle className="text-lg font-semibold tracking-tight text-slate-50">
                  {openArticle.title}
                </DialogTitle>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-400">
                  {openArticle.ticket_categories && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-slate-300">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: openArticle.ticket_categories.color || "#64748b",
                        }}
                      />
                      {openArticle.ticket_categories.name}
                    </span>
                  )}
                  <span className="flex items-center gap-1 tabular-nums">
                    <Eye className="h-3 w-3" />
                    {openArticle.views ?? 0}
                  </span>
                  {openArticle.fecha_publicacion && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <CalendarDays className="h-3 w-3" />
                      Publicado{" "}
                      {format(new Date(openArticle.fecha_publicacion), "dd MMM yyyy", {
                        locale: es,
                      })}
                    </span>
                  )}
                  {openArticle.ultima_revision && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <CalendarDays className="h-3 w-3" />
                      Última revisión{" "}
                      {format(new Date(openArticle.ultima_revision), "dd MMM yyyy", {
                        locale: es,
                      })}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    {openArticle.author_id ? (
                      <User className="h-3 w-3" />
                    ) : (
                      <Building2 className="h-3 w-3" />
                    )}
                    {openArticle.profiles?.full_name || "Equipo de TI"}
                  </span>
                </div>
              </DialogHeader>

              <div className="prose prose-sm prose-invert mt-4 max-w-none prose-p:leading-relaxed prose-pre:bg-[#0B0E14]">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {openArticle.content ?? ""}
                </ReactMarkdown>
              </div>

              {/* Valoraciones */}
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-4">
                <span className="text-xs text-slate-400">
                  ¿Te resultó útil este artículo?
                </span>
                <div className="ml-auto flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={feedback.isPending}
                    onClick={() =>
                      feedback.mutate({ articleId: openArticle.id, util: true })
                    }
                    className={cn(TICKET_BUTTON_OUTLINE, "h-8 gap-1.5 text-xs")}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" /> Sí
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={feedback.isPending}
                    onClick={() =>
                      feedback.mutate({ articleId: openArticle.id, util: false })
                    }
                    className={cn(TICKET_BUTTON_OUTLINE, "h-8 gap-1.5 text-xs")}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" /> No
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

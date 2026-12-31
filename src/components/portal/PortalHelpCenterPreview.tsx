import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen, FileText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { portalService } from "@/services/portalService";
import { cn } from "@/lib/utils";

export function PortalHelpCenterPreview() {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");

  const { data: articles = [], isLoading } = useQuery({
    queryKey: ["portal-faqs-home"],
    queryFn: () => portalService.fetchPublicArticles(),
    staleTime: 5 * 60 * 1000,
  });

  function search() {
    const term = query.trim();
    navigate(
      term ? `/portal/centro-ayuda?q=${encodeURIComponent(term)}` : "/portal/centro-ayuda",
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-indigo-300" />
          <h2 className="text-sm font-semibold tracking-tight text-slate-100">Centro de Ayuda</h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-xs font-medium text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
          onClick={() => navigate("/portal/centro-ayuda")}
        >
          Ver todo
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-[#131722] p-4 text-slate-100 shadow-none">
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            search();
          }}
        >
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Busca soluciones: red, correo, impresora…"
              className="h-9 rounded-lg border-white/[0.08] bg-white/[0.03] pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            className="h-9 shrink-0 gap-1.5 border border-white/[0.08] bg-white/[0.04] px-3.5 text-xs font-medium text-slate-200 shadow-none hover:bg-white/[0.08] hover:text-slate-50 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0"
          >
            Buscar
          </Button>
        </form>

        <div className="mt-3 border-t border-white/[0.06] pt-2">
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg bg-white/[0.04]" />
              ))}
            </div>
          ) : articles.length === 0 ? (
            <p className="px-1 py-4 text-center text-xs text-slate-400">
              Aún no hay artículos publicados en el centro de ayuda.
            </p>
          ) : (
            <div className="grid gap-1 md:grid-cols-2">
              {articles.slice(0, 4).map((article) => (
                <button
                  key={article.id}
                  type="button"
                  onClick={() =>
                    navigate(`/portal/centro-ayuda?articulo=${encodeURIComponent(article.id)}`)
                  }
                  className={cn(
                    "ki-focus-ring group flex w-full items-start gap-2.5 rounded-xl px-2 py-2.5 text-left transition-colors",
                    "hover:bg-white/[0.03]",
                  )}
                >
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500 transition-colors group-hover:text-indigo-300" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-slate-200 transition-colors group-hover:text-indigo-100">
                      {article.title}
                    </span>
                    <span className="mt-0.5 block line-clamp-1 text-xs text-slate-500">
                      {article.content?.replace(/[#*_>`]/g, "").slice(0, 150)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

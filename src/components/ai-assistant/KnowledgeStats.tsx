import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, MessageSquare, CheckCircle2, XCircle, TrendingUp, Users, BookOpen } from "lucide-react";
import type { KnowledgeDashboardStats } from "@/types/ai-assistant";

interface KnowledgeStatsProps {
  stats: KnowledgeDashboardStats | null;
  isLoading: boolean;
}

const DARK_CARD =
  "rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";

export function KnowledgeStats({ stats, isLoading }: KnowledgeStatsProps) {
  if (isLoading || !stats) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className={DARK_CARD}>
            <CardContent className="p-4">
              <div className="h-14 animate-pulse rounded-lg bg-white/[0.04]" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const cards = [
    { title: "Documentos", value: stats.total_documentos, icon: FileText },
    { title: "Consultas Realizadas", value: stats.consultas_realizadas, icon: MessageSquare },
    { title: "Consultas Exitosas", value: stats.consultas_exitosas, icon: CheckCircle2 },
    { title: "Sin Respuesta", value: stats.consultas_sin_respuesta, icon: XCircle },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.title} className={DARK_CARD}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {card.title}
                </p>
                <card.icon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-50">
                {card.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className={DARK_CARD}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-slate-100">
              <TrendingUp className="h-4 w-4 text-indigo-400" />
              Top Categorías
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_categorias.length === 0 ? (
              <p className="text-xs text-slate-400">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {stats.top_categorias.slice(0, 5).map((cat, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="truncate text-slate-300">{cat.nombre}</span>
                    <span className="ml-2 font-medium tabular-nums text-slate-200">
                      {cat.total}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={DARK_CARD}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-slate-100">
              <BookOpen className="h-4 w-4 text-indigo-400" />
              Top Preguntas
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_preguntas.length === 0 ? (
              <p className="text-xs text-slate-400">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {stats.top_preguntas.slice(0, 5).map((q, i) => (
                  <div key={i} className="flex items-start justify-between gap-2 text-sm">
                    <span className="truncate text-slate-400">{q.pregunta}</span>
                    <span className="shrink-0 font-medium tabular-nums text-slate-200">
                      {q.total}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={DARK_CARD}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm text-slate-100">
              <Users className="h-4 w-4 text-indigo-400" />
              Top Creadores de Conocimiento
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_creadores.length === 0 ? (
              <p className="text-xs text-slate-400">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {stats.top_creadores.slice(0, 5).map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="truncate text-slate-300">{c.nombre}</span>
                    <span className="ml-2 font-medium tabular-nums text-slate-200">
                      {c.total}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

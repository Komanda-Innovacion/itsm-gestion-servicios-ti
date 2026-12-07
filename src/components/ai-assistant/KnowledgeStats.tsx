import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  FileText,
  MessageSquare,
  CheckCircle2,
  XCircle,
  TrendingUp,
  Users,
  BookOpen,
} from "lucide-react";
import type { KnowledgeDashboardStats } from "@/types/ai-assistant";

interface KnowledgeStatsProps {
  stats: KnowledgeDashboardStats | null;
  isLoading: boolean;
}

export function KnowledgeStats({ stats, isLoading }: KnowledgeStatsProps) {
  if (isLoading || !stats) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <div className="h-20 animate-pulse bg-muted rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  const cards = [
    {
      title: "Documentos",
      value: stats.total_documentos,
      icon: FileText,
      color: "text-blue-600",
      bg: "bg-blue-100 dark:bg-blue-900/30",
    },
    {
      title: "Consultas Realizadas",
      value: stats.consultas_realizadas,
      icon: MessageSquare,
      color: "text-purple-600",
      bg: "bg-purple-100 dark:bg-purple-900/30",
    },
    {
      title: "Consultas Exitosas",
      value: stats.consultas_exitosas,
      icon: CheckCircle2,
      color: "text-green-600",
      bg: "bg-green-100 dark:bg-green-900/30",
    },
    {
      title: "Sin Respuesta",
      value: stats.consultas_sin_respuesta,
      icon: XCircle,
      color: "text-red-600",
      bg: "bg-red-100 dark:bg-red-900/30",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.title}>
            <CardContent className="p-6 flex items-center gap-4">
              <div className={`p-3 rounded-lg ${card.bg}`}>
                <card.icon className={`h-6 w-6 ${card.color}`} />
              </div>
              <div>
                <p className="text-2xl font-bold">{card.value}</p>
                <p className="text-sm text-muted-foreground">{card.title}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              Top Categorías
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_categorias.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {stats.top_categorias.slice(0, 5).map((cat, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="truncate">{cat.nombre}</span>
                    <span className="font-medium ml-2">{cat.total}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <BookOpen className="h-4 w-4" />
              Top Preguntas
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_preguntas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {stats.top_preguntas.slice(0, 5).map((q, i) => (
                  <div key={i} className="flex items-start justify-between text-sm gap-2">
                    <span className="truncate text-muted-foreground">{q.pregunta}</span>
                    <span className="font-medium shrink-0">{q.total}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="h-4 w-4" />
              Top Creadores de Conocimiento
            </CardTitle>
          </CardHeader>
          <CardContent>
            {stats.top_creadores.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin datos</p>
            ) : (
              <div className="space-y-2">
                {stats.top_creadores.slice(0, 5).map((c, i) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <span className="truncate">{c.nombre}</span>
                    <span className="font-medium ml-2">{c.total}</span>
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

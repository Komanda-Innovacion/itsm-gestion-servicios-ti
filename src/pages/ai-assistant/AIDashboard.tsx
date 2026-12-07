import { useQuery } from "@tanstack/react-query";
import { BarChart4, Brain, TrendingUp, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { KnowledgeStats } from "@/components/ai-assistant/KnowledgeStats";
import { queryService } from "@/services/ai/queryService";
import { useNavigate } from "react-router-dom";

export default function AIDashboard() {
  const navigate = useNavigate();

  const { data: stats, isLoading } = useQuery({
    queryKey: ["ai-dashboard-stats"],
    queryFn: () => queryService.fetchDashboardStats(),
    refetchInterval: 30000,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BarChart4 className="h-6 w-6 text-primary" />
            Dashboard de Conocimiento
          </h1>
          <p className="text-sm text-muted-foreground">
            Métricas y estadísticas del asistente IA y base de conocimiento
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate("/ai-assistant/chat")}>
            <Brain className="mr-2 h-4 w-4" />
            Ir al Chat
          </Button>
          <Button variant="outline" onClick={() => navigate("/ai-assistant/knowledge")}>
            <TrendingUp className="mr-2 h-4 w-4" />
            Administrar
          </Button>
        </div>
      </div>

      <KnowledgeStats stats={stats} isLoading={isLoading} />

      {stats && stats.consultas_realizadas > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <ArrowUpRight className="h-5 w-5 text-green-500" />
              Resumen de Efectividad
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Tasa de Éxito</p>
                <p className="text-3xl font-bold text-green-600">
                  {stats.consultas_realizadas > 0
                    ? `${((stats.consultas_exitosas / stats.consultas_realizadas) * 100).toFixed(1)}%`
                    : "0%"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Tasa Sin Respuesta</p>
                <p className="text-3xl font-bold text-red-600">
                  {stats.consultas_realizadas > 0
                    ? `${((stats.consultas_sin_respuesta / stats.consultas_realizadas) * 100).toFixed(1)}%`
                    : "0%"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Documentos por Consulta</p>
                <p className="text-3xl font-bold text-primary">
                  {stats.consultas_realizadas > 0
                    ? (stats.total_documentos / Math.max(stats.consultas_realizadas, 1)).toFixed(1)
                    : "0"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

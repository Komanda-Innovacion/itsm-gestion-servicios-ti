import { useQuery } from "@tanstack/react-query";
import { BarChart4, Brain, TrendingUp, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { KnowledgeStats } from "@/components/ai-assistant/KnowledgeStats";
import { queryService } from "@/services/ai/queryService";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { TICKET_BUTTON_OUTLINE } from "@/components/helpdesk/ticketModalStyles";
import { TICKET_CARD } from "@/components/helpdesk/ticketDarkStyles";
import "@/components/intelligence-dashboard/intelligence.css";

export default function AIDashboard() {
  const navigate = useNavigate();

  const { data: stats, isLoading } = useQuery({
    queryKey: ["ai-dashboard-stats"],
    queryFn: () => queryService.fetchDashboardStats(),
    refetchInterval: 30000,
  });

  return (
    <section
      className="ki-surface relative -m-4 min-h-[calc(100vh-4rem)] space-y-4 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6"
      aria-label="Dashboard de conocimiento"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="type-page-title flex items-center gap-2">
            <BarChart4 className="h-6 w-6 text-indigo-400" />
            Dashboard de conocimiento
          </h1>
          <p className="type-meta mt-1">
            Métricas y estadísticas del asistente IA y base de conocimiento
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => navigate("/ai-assistant/chat")}
            className={cn(TICKET_BUTTON_OUTLINE, "gap-2")}
          >
            <Brain className="h-4 w-4" />
            Ir al Chat
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate("/ai-assistant/knowledge")}
            className={cn(TICKET_BUTTON_OUTLINE, "gap-2")}
          >
            <TrendingUp className="h-4 w-4" />
            Administrar
          </Button>
        </div>
      </div>

      <KnowledgeStats stats={stats} isLoading={isLoading} />

      {stats && stats.consultas_realizadas > 0 && (
        <Card className={TICKET_CARD}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg text-slate-100">
              <ArrowUpRight className="h-5 w-5 text-indigo-400" />
              Resumen de Efectividad
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Tasa de Éxito
                </p>
                <p className="text-3xl font-semibold tabular-nums text-emerald-400">
                  {stats.consultas_realizadas > 0
                    ? `${((stats.consultas_exitosas / stats.consultas_realizadas) * 100).toFixed(1)}%`
                    : "0%"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Tasa Sin Respuesta
                </p>
                <p className="text-3xl font-semibold tabular-nums text-rose-400">
                  {stats.consultas_realizadas > 0
                    ? `${((stats.consultas_sin_respuesta / stats.consultas_realizadas) * 100).toFixed(1)}%`
                    : "0%"}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Documentos por Consulta
                </p>
                <p className="text-3xl font-semibold tabular-nums text-indigo-300">
                  {stats.consultas_realizadas > 0
                    ? (stats.total_documentos / Math.max(stats.consultas_realizadas, 1)).toFixed(1)
                    : "0"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}

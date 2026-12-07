import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Bot, FileCheck2, Unplug, Users, Activity } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";

interface PortalAnalytics {
  dias: number;
  sesiones_totales: number;
  consultas: number;
  resueltas: number;
  escaladas: number;
  abandonadas: number;
  en_curso: number;
  conversion_ticket: number;
  tiempo_promedio_consulta_ticket_horas: number | null;
  respuestas_sin_contexto: number;
  sesiones_sin_fuentes: number;
  temas_frecuentes: { tema: string; total: number }[] | null;
  articulos_mas_consultados: { titulo: string; total: number }[] | null;
  valoraciones_articulos:
    | { id: string; titulo: string; utiles: number; no_utiles: number }[]
    | null;
}

/**
 * Desenlaces (definiciones ancladas a portal_analytics_summary()):
 *  - resuelta: el COLABORADOR confirmó que la solución funcionó.
 *  - escalada: la conversación terminó en un ticket (ayuda humana).
 *  - abandonada: sigue activa sin mensajes nuevos hace más de 3 días.
 * Dejar de responder NO se interpreta como solución.
 */
export default function PortalAnalyticsPage() {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [days, setDays] = useState("30");

  const { data, isLoading, error } = useQuery({
    queryKey: ["portal-analytics", days],
    queryFn: async (): Promise<PortalAnalytics> => {
      const { data: result, error } = await supabase.rpc("portal_analytics_summary", {
        p_days: Number(days),
      });
      if (error) throw error;
      return result as unknown as PortalAnalytics;
    },
    enabled: isAdmin,
  });

  if (!isAdmin) {
    navigate("/");
    return null;
  }

  const pct = (v: number, total: number) =>
    total > 0 ? `${Math.round((v / total) * 100)}%` : "0%";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-primary" />
            Analítica del Portal de Soporte
          </h1>
          <p className="text-sm text-muted-foreground">
            Autoservicio: asistente IA, contenido y conversión a tickets
          </p>
        </div>
        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">Últimos 7 días</SelectItem>
            <SelectItem value="30">Últimos 30 días</SelectItem>
            <SelectItem value="90">Últimos 90 días</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : error || !data ? (
        <Card>
          <CardContent className="p-4 text-sm text-destructive">
            No se pudo cargar la analítica del portal: {(error as Error)?.message}
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              icon={<Bot className="h-4 w-4" />}
              label="Consultas al asistente"
              value={data.consultas}
            />
            <StatCard
              icon={<Users className="h-4 w-4" />}
              label="Conversaciones"
              value={data.sesiones_totales}
            />
            <StatCard
              icon={<FileCheck2 className="h-4 w-4" />}
              label="Resueltas (confirmadas)"
              value={`${data.resueltas} (${pct(data.resueltas, data.sesiones_totales)})`}
            />
            <StatCard
              icon={<Activity className="h-4 w-4" />}
              label="Escaladas a ticket"
              value={`${data.escaladas} (${pct(data.escaladas, data.sesiones_totales)})`}
            />
            <StatCard
              icon={<Unplug className="h-4 w-4" />}
              label="Abandonadas (>3 días sin actividad)"
              value={`${data.abandonadas} (${pct(data.abandonadas, data.sesiones_totales)})`}
            />
            <StatCard
              label="En curso"
              value={data.en_curso}
              icon={<Activity className="h-4 w-4" />}
            />
            <StatCard
              label="Conversión a ticket"
              value={`${data.conversion_ticket} (${pct(data.conversion_ticket, data.sesiones_totales)})`}
              icon={<FileCheck2 className="h-4 w-4" />}
            />
            <StatCard
              label="Tiempo promedio consulta → ticket"
              value={
                data.tiempo_promedio_consulta_ticket_horas != null
                  ? `${data.tiempo_promedio_consulta_ticket_horas} h`
                  : "—"
              }
              icon={<Activity className="h-4 w-4" />}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <ListCard
              title="Temas más frecuentes"
              items={(data.temas_frecuentes ?? []).map((t) => ({ label: t.tema, total: t.total }))}
              empty="Sin temas registrados"
            />
            <ListCard
              title="Artículos más consultados (fuentes)"
              items={(data.articulos_mas_consultados ?? []).map((t) => ({
                label: t.titulo,
                total: t.total,
              }))}
              empty="Sin fuentes citadas aún"
            />
            <ListCard
              title="Valoraciones de artículos (útil / no útil)"
              items={(data.valoraciones_articulos ?? []).map((v) => ({
                label: `${v.titulo} · utiles ${v.utiles} / no ${v.no_utiles}`,
                total: v.utiles + v.no_utiles,
              }))}
              empty="Sin valoraciones todavía"
            />
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Calidad de respuestas</CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-1">
                <p>
                  Respuestas sin fuentes citadas: <strong>{data.respuestas_sin_contexto}</strong>
                </p>
                <p>
                  Consultas igual sin buscar: <strong>{data.sesiones_sin_fuentes}</strong>
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
}) {
  return (
    <Card>
      <CardContent className="p-4 space-y-1">
        <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
          {icon}
          <span className="line-clamp-2">{label}</span>
        </div>
        <p className="text-xl font-semibold">{value}</p>
      </CardContent>
    </Card>
  );
}

function ListCard({
  title,
  items,
  empty,
}: {
  title: string;
  items: { label: string; total: number }[];
  empty: string;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <p className="text-xs text-muted-foreground">{empty}</p>
        ) : (
          <div className="space-y-1">
            {items.map((i, idx) => (
              <div key={idx} className="flex justify-between text-sm gap-2">
                <span className="truncate">{i.label}</span>
                <span className="text-muted-foreground shrink-0">{i.total}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

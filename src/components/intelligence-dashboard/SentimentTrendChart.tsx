import {
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { CustomerExperienceTrendPoint } from "@/types/customerExperience";

interface Props {
  trends: CustomerExperienceTrendPoint[];
}

export function SentimentTrendChart({ trends }: Props) {
  const datos = trends.map((p) => ({
    ...p,
    etiqueta: (() => {
      try {
        return format(parseISO(p.bucket), "dd MMM", { locale: es });
      } catch (_error) {
        return p.bucket;
      }
    })(),
  }));
  const hayAnalisis = datos.some((d) => d.analyzed_customer > 0 || d.analyzed_agent > 0);

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Tendencia del sentimiento y frustración</CardTitle>
        <CardDescription>
          Serie diaria (UTC). Cada línea cuenta interacciones analizadas de cliente; el score
          promedio usa escala 0-100.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {datos.length === 0 || !hayAnalisis ? (
          <div className="flex h-[260px] flex-col items-center justify-center gap-2 text-center">
            <p className="text-sm font-medium">Sin serie para graficar</p>
            <p className="type-meta max-w-sm">
              Aún no hay interacciones analizadas en el periodo. La gráfica se llenará conforme el
              procesamiento asíncrono complete los análisis.
            </p>
          </div>
        ) : (
          <div className="h-[260px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="etiqueta" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                <YAxis yAxisId="left" tick={{ fontSize: 11 }} allowDecimals={false} />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 100]}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip />
                <Legend />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="positive"
                  name="Positivo"
                  stroke="#16a34a"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="negative"
                  name="Negativo"
                  stroke="#dc2626"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="high_frustration"
                  name="Frustración alta"
                  stroke="#f59e0b"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avg_sentiment_score"
                  name="Score promedio"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  connectNulls
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

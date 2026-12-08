import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart3, ShieldAlert, Smile, Target } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import type { SentimentDashboardData } from "@/services/ticketSentimentService";

interface SentimentEvolutionCardProps {
  data: SentimentDashboardData;
}

const COLORS = ["#22c55e", "#94a3b8", "#ef4444", "#64748b"];

export function SentimentEvolutionCard({ data }: SentimentEvolutionCardProps) {
  const trend = data.trend.map((item) => ({
    ...item,
    fecha: format(parseISO(item.date), "dd MMM", { locale: es }),
  }));

  const kpis = [
    { label: "Análisis", value: data.total, icon: BarChart3 },
    { label: "Negativos", value: data.negative, icon: Smile },
    { label: "Riesgo alto", value: data.highRisk, icon: ShieldAlert },
    { label: "Confianza", value: `${(data.averageConfidence * 100).toFixed(0)}%`, icon: Target },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Evolución del sentimiento</CardTitle>
        <p className="text-sm text-muted-foreground">
          Señales detectadas en descripciones y comentarios del periodo seleccionado.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {kpis.map(({ label, value, icon: Icon }) => (
            <div key={label} className="rounded-lg border bg-muted/20 p-3">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Icon className="h-4 w-4" />
                <span className="text-xs">{label}</span>
              </div>
              <p className="mt-1 text-xl font-semibold">{value}</p>
            </div>
          ))}
        </div>

        {data.total === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No hay análisis completados en el periodo seleccionado.
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="h-[260px]">
              <p className="mb-2 text-sm font-medium">Puntaje promedio por día</p>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                  <YAxis domain={[-1, 1]} ticks={[-1, 0, 1]} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value: number) => [value.toFixed(2), "Puntaje"]} />
                  <Line type="monotone" dataKey="averageScore" name="Sentimiento" stroke="#6366f1" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="h-[260px]">
              <p className="mb-2 text-sm font-medium">Distribución</p>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.bySentiment} layout="vertical" margin={{ left: 12, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value: number) => [value, "Análisis"]} />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                    {data.bySentiment.map((entry, index) => (
                      <Cell key={entry.name} fill={COLORS[index]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

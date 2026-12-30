import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { SENTIMENT_LABEL, type SentimentIA } from "@/types/customerExperience";

interface Props {
  distribution: Record<SentimentIA, number>;
  percentages: Record<SentimentIA, number | null>;
  analyzed: number;
  eligible: number;
  coveragePct: number | null;
  avgSentimentScore: number | null;
  frustrationIndex: number | null;
  highFrustration: number;
}

const COLORES: Record<SentimentIA, string> = {
  positive: "#16a34a",
  neutral: "#64748b",
  negative: "#dc2626",
  mixed: "#f59e0b",
  undetermined: "#94a3b8",
};

const CLASES_COLOR: Record<SentimentIA, string> = {
  positive: "bg-green-600",
  neutral: "bg-slate-500",
  negative: "bg-red-600",
  mixed: "bg-amber-500",
  undetermined: "bg-slate-400",
};

const ORDEN: SentimentIA[] = ["positive", "neutral", "negative", "mixed", "undetermined"];

export function SentimentDistribution({
  distribution,
  percentages,
  analyzed,
  eligible,
  coveragePct,
  avgSentimentScore,
  frustrationIndex,
  highFrustration,
}: Props) {
  const datos = ORDEN.map((key) => ({
    key,
    name: SENTIMENT_LABEL[key],
    value: distribution[key] ?? 0,
    pct: percentages[key],
    color: COLORES[key],
  })).filter((d) => d.value > 0);

  return (
    <Card className="h-full">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base">Distribución de sentimiento del cliente</CardTitle>
            <CardDescription>
              Mensajes auténticos del cliente analizados en el periodo.
            </CardDescription>
          </div>
          <Badge variant="outline">
            {analyzed} de {eligible} elegibles
            {coveragePct !== null ? ` · ${coveragePct}% cobertura` : ""}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        {analyzed === 0 ? (
          <div className="flex h-[240px] flex-col items-center justify-center gap-2 text-center">
            <p className="text-sm font-medium">Sin interacciones analizadas</p>
            <p className="type-meta max-w-sm">
              No hay mensajes de cliente analizados para el periodo y filtros seleccionados. Verifica
              que el análisis de experiencia esté habilitado y que existan interacciones elegibles.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="h-[240px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={datos}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {datos.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [`${value} interacciones`, name]}
                  />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 self-center">
              {ORDEN.map((key) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <span className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${CLASES_COLOR[key]}`} />
                    {SENTIMENT_LABEL[key]}
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {distribution[key] ?? 0}
                    {percentages[key] !== null && percentages[key] !== undefined
                      ? ` · ${percentages[key]}%`
                      : ""}
                  </span>
                </div>
              ))}
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-muted-foreground">
                <div className="rounded-md bg-muted/50 p-2">
                  Score promedio
                  <div className="text-sm font-semibold text-foreground tabular-nums">
                    {avgSentimentScore !== null ? `${avgSentimentScore}/100` : "—"}
                  </div>
                </div>
                <div className="rounded-md bg-muted/50 p-2">
                  Frustración alta/crítica
                  <div className="text-sm font-semibold text-foreground tabular-nums">
                    {highFrustration}
                    {frustrationIndex !== null ? ` · ${frustrationIndex}%` : ""}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

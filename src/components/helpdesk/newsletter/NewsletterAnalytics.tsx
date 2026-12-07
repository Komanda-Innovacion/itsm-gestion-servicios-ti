import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Newsletter } from "@/services/newsletterService";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ComposedChart,
} from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { TrendingUp, Mail, Eye, Users, Sparkles, Target, BarChart3 } from "lucide-react";

interface NewsletterAnalyticsProps {
  newsletters: Newsletter[];
}

const CHART_COLORS = [
  "hsl(var(--primary))",
  "hsl(262, 83%, 58%)",
  "hsl(280, 65%, 60%)",
  "hsl(300, 76%, 72%)",
  "hsl(330, 80%, 60%)",
];

export function NewsletterAnalytics({ newsletters }: NewsletterAnalyticsProps) {
  const sentNewsletters = newsletters.filter((n) => n.status === "sent");

  const stats = useMemo(() => {
    const totalSent = sentNewsletters.reduce((sum, n) => sum + n.recipients_count, 0);
    const totalOpened = sentNewsletters.reduce((sum, n) => sum + n.open_count, 0);
    const avgOpenRate = totalSent > 0 ? (totalOpened / totalSent) * 100 : 0;

    return {
      totalNewsletters: sentNewsletters.length,
      totalSent,
      totalOpened,
      avgOpenRate,
    };
  }, [sentNewsletters]);

  const openRateTrend = useMemo(() => {
    return sentNewsletters
      .slice(0, 10)
      .reverse()
      .map((n) => ({
        name: n.title.substring(0, 12) + (n.title.length > 12 ? "..." : ""),
        fullName: n.title,
        openRate:
          n.recipients_count > 0 ? Math.round((n.open_count / n.recipients_count) * 100) : 0,
        sent: n.recipients_count,
        opened: n.open_count,
      }));
  }, [sentNewsletters]);

  const monthlyData = useMemo(() => {
    const byMonth: Record<string, { sent: number; opened: number; count: number }> = {};

    sentNewsletters.forEach((n) => {
      if (n.sent_at) {
        const month = format(new Date(n.sent_at), "MMM yyyy", { locale: es });
        if (!byMonth[month]) {
          byMonth[month] = { sent: 0, opened: 0, count: 0 };
        }
        byMonth[month].sent += n.recipients_count;
        byMonth[month].opened += n.open_count;
        byMonth[month].count += 1;
      }
    });

    return Object.entries(byMonth).map(([month, data]) => ({
      month,
      ...data,
      openRate: data.sent > 0 ? Math.round((data.opened / data.sent) * 100) : 0,
    }));
  }, [sentNewsletters]);

  const categoryDistribution = useMemo(() => {
    const byCategory: Record<string, { name: string; count: number; color: string }> = {};

    sentNewsletters.forEach((n) => {
      const catName = n.ticket_categories?.name || "Sin categoría";
      const catColor = n.ticket_categories?.color || "#6b7280";

      if (!byCategory[catName]) {
        byCategory[catName] = { name: catName, count: 0, color: catColor };
      }
      byCategory[catName].count += 1;
    });

    return Object.values(byCategory);
  }, [sentNewsletters]);

  const chartConfig = {
    openRate: {
      label: "Tasa de Apertura",
      color: "hsl(var(--primary))",
    },
    sent: {
      label: "Enviados",
      color: "hsl(var(--muted-foreground))",
    },
    opened: {
      label: "Abiertos",
      color: "hsl(var(--primary))",
    },
  };

  if (sentNewsletters.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <div className="h-20 w-20 rounded-full bg-primary/10 flex items-center justify-center mb-6">
            <BarChart3 className="h-10 w-10 text-primary/60" />
          </div>
          <h3 className="text-xl font-semibold mb-2">Sin datos de analytics</h3>
          <p className="text-muted-foreground text-center max-w-sm">
            Envía tu primer newsletter para comenzar a ver estadísticas y métricas de rendimiento
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card className="relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent" />
          <CardContent className="relative p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Mail className="h-5 w-5 text-primary" />
              </div>
              <Sparkles className="h-4 w-4 text-primary/40" />
            </div>
            <p className="text-3xl font-bold">{stats.totalNewsletters}</p>
            <p className="text-sm text-muted-foreground mt-1">Newsletters Enviados</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent" />
          <CardContent className="relative p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              </div>
            </div>
            <p className="text-3xl font-bold">{stats.totalSent.toLocaleString()}</p>
            <p className="text-sm text-muted-foreground mt-1">Total Destinatarios</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent" />
          <CardContent className="relative p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Eye className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
            </div>
            <p className="text-3xl font-bold">{stats.totalOpened.toLocaleString()}</p>
            <p className="text-sm text-muted-foreground mt-1">Total Aperturas</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden group hover:shadow-md transition-shadow">
          <div className="absolute inset-0 bg-gradient-to-br from-violet-500/5 to-transparent" />
          <CardContent className="relative p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="h-10 w-10 rounded-lg bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center group-hover:scale-110 transition-transform">
                <Target className="h-5 w-5 text-violet-600 dark:text-violet-400" />
              </div>
              {stats.avgOpenRate >= 20 && <TrendingUp className="h-4 w-4 text-emerald-500" />}
            </div>
            <div className="flex items-baseline gap-1">
              <p className="text-3xl font-bold">{stats.avgOpenRate.toFixed(1)}</p>
              <span className="text-lg text-muted-foreground">%</span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">Tasa Promedio</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Open Rate by Newsletter */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Tasa de Apertura por Newsletter
            </CardTitle>
            <CardDescription>Últimos 10 newsletters enviados</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={openRateTrend} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={90}
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                  />
                  <ChartTooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-background border rounded-lg shadow-lg p-3">
                            <p className="font-medium text-sm mb-1">{data.fullName}</p>
                            <p className="text-primary font-bold">{data.openRate}% apertura</p>
                            <p className="text-xs text-muted-foreground">
                              {data.opened} de {data.sent} abiertos
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar
                    dataKey="openRate"
                    fill="hsl(var(--primary))"
                    radius={[0, 4, 4, 0]}
                    className="transition-shadow"
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Category Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              Distribución por Categoría
            </CardTitle>
            <CardDescription>Newsletters enviados por categoría</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryDistribution}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={3}
                    dataKey="count"
                    nameKey="name"
                  >
                    {categoryDistribution.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.color || CHART_COLORS[index % CHART_COLORS.length]}
                        className="transition-shadow hover:opacity-80"
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        const percentage = ((data.count / stats.totalNewsletters) * 100).toFixed(0);
                        return (
                          <div className="bg-background border rounded-lg shadow-lg p-3">
                            <div className="flex items-center gap-2 mb-1">
                              <div
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: data.color }}
                              />
                              <p className="font-medium text-sm">{data.name}</p>
                            </div>
                            <p className="text-muted-foreground text-xs">
                              {data.count} newsletters ({percentage}%)
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={36}
                    formatter={(value, entry: any) => (
                      <span className="text-sm text-muted-foreground">{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Monthly Trend */}
        {monthlyData.length > 1 && (
          <Card className="md:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-medium flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" />
                Tendencia Mensual
              </CardTitle>
              <CardDescription>Envíos, aperturas y tasa de apertura por mes</CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlyData} margin={{ left: 0, right: 20 }}>
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} tickLine={false} />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fontSize: 12 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <ChartTooltip
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-background border rounded-lg shadow-lg p-3">
                              <p className="font-medium text-sm mb-2">{label}</p>
                              {payload.map((entry: any, index) => (
                                <div key={index} className="flex items-center gap-2 text-sm">
                                  <div
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  <span className="text-muted-foreground">{entry.name}:</span>
                                  <span className="font-medium">
                                    {entry.value}
                                    {entry.name === "Tasa %" ? "%" : ""}
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      height={36}
                      formatter={(value) => (
                        <span className="text-sm text-muted-foreground">{value}</span>
                      )}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="sent"
                      fill="hsl(var(--muted))"
                      name="Enviados"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="opened"
                      fill="hsl(var(--primary))"
                      name="Abiertos"
                      radius={[4, 4, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="openRate"
                      stroke="hsl(262, 83%, 58%)"
                      strokeWidth={2.5}
                      dot={{ r: 4, strokeWidth: 2, fill: "white" }}
                      name="Tasa %"
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartContainer>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

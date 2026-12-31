import { useMemo } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Newsletter } from "@/services/newsletterService";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Line,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ComposedChart,
} from "recharts";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { TrendingUp, Mail, Eye, Users, Target, BarChart3 } from "lucide-react";

interface NewsletterAnalyticsProps {
  newsletters: Newsletter[];
}

const CHART_COLORS = ["#6366F1", "#818CF8", "#A5B4FC", "#4F46E5", "#C7D2FE"];

const ANALYTICS_CARD =
  "rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";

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

  const summaryCards = [
    { label: "Newsletters Enviados", value: stats.totalNewsletters, icon: Mail },
    { label: "Total Destinatarios", value: stats.totalSent.toLocaleString(), icon: Users },
    { label: "Total Aperturas", value: stats.totalOpened.toLocaleString(), icon: Eye },
    { label: "Tasa Promedio", value: `${stats.avgOpenRate.toFixed(1)}%`, icon: Target },
  ];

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
      color: "#818CF8",
    },
    sent: {
      label: "Enviados",
      color: "#475569",
    },
    opened: {
      label: "Abiertos",
      color: "#6366F1",
    },
  };

  if (sentNewsletters.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.08] py-12 text-center">
        <BarChart3 className="mb-4 h-10 w-10 text-slate-500" />
        <h3 className="text-sm font-medium text-slate-200">Sin datos de analytics</h3>
        <p className="mt-1 max-w-sm text-xs text-slate-400">
          Envía tu primer newsletter para comenzar a ver estadísticas y métricas de rendimiento
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {summaryCards.map(({ label, value, icon: Icon }) => (
          <Card key={label} className={ANALYTICS_CARD}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  {label}
                </p>
                <Icon className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              </div>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-slate-50">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Open Rate by Newsletter */}
        <Card className={ANALYTICS_CARD}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-100">
              <BarChart3 className="h-4 w-4 text-indigo-400" />
              Tasa de Apertura por Newsletter
            </CardTitle>
            <CardDescription className="text-xs text-slate-400">
              Últimos 10 newsletters enviados
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={openRateTrend} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fontSize: 12, fill: "#94a3b8" }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={90}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    tickLine={false}
                  />
                  <ChartTooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="rounded-xl border border-white/10 bg-[#171C2A] p-3 shadow-2xl shadow-black/60">
                            <p className="mb-1 text-sm font-medium text-slate-100">
                              {data.fullName}
                            </p>
                            <p className="font-semibold text-indigo-300">{data.openRate}% apertura</p>
                            <p className="text-xs text-slate-400">
                              {data.opened} de {data.sent} abiertos
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="openRate" fill="#6366F1" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Category Distribution */}
        <Card className={ANALYTICS_CARD}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-100">
              <Target className="h-4 w-4 text-indigo-400" />
              Distribución por Categoría
            </CardTitle>
            <CardDescription className="text-xs text-slate-400">
              Newsletters enviados por categoría
            </CardDescription>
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
                        className="transition-opacity hover:opacity-80"
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        const percentage = ((data.count / stats.totalNewsletters) * 100).toFixed(0);
                        return (
                          <div className="rounded-xl border border-white/10 bg-[#171C2A] p-3 shadow-2xl shadow-black/60">
                            <div className="mb-1 flex items-center gap-2">
                              <span
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: data.color }}
                              />
                              <p className="text-sm font-medium text-slate-100">{data.name}</p>
                            </div>
                            <p className="text-xs text-slate-400">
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
                    formatter={(value) => (
                      <span className="text-xs text-slate-400">{value}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </ChartContainer>
          </CardContent>
        </Card>

        {/* Monthly Trend */}
        {monthlyData.length > 1 && (
          <Card className={`${ANALYTICS_CARD} md:col-span-2`}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-100">
                <TrendingUp className="h-4 w-4 text-indigo-400" />
                Tendencia Mensual
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Envíos, aperturas y tasa de apertura por mes
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChartContainer config={chartConfig} className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlyData} margin={{ left: 0, right: 20 }}>
                    <XAxis
                      dataKey="month"
                      tick={{ fontSize: 12, fill: "#94a3b8" }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 12, fill: "#94a3b8" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 100]}
                      unit="%"
                      tick={{ fontSize: 12, fill: "#94a3b8" }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <ChartTooltip
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="rounded-xl border border-white/10 bg-[#171C2A] p-3 shadow-2xl shadow-black/60">
                              <p className="mb-2 text-sm font-medium text-slate-100">{label}</p>
                              {payload.map((entry: any, index) => (
                                <div key={index} className="flex items-center gap-2 text-sm">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: entry.color }}
                                  />
                                  <span className="text-slate-400">{entry.name}:</span>
                                  <span className="font-medium text-slate-100">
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
                        <span className="text-xs text-slate-400">{value}</span>
                      )}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="sent"
                      fill="#475569"
                      name="Enviados"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="opened"
                      fill="#6366F1"
                      name="Abiertos"
                      radius={[4, 4, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="openRate"
                      stroke="#818CF8"
                      strokeWidth={2.5}
                      dot={{ r: 4, strokeWidth: 2, fill: "#0B0E14" }}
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

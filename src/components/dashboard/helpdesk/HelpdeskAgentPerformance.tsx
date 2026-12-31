import { useMemo, type CSSProperties } from "react";
import { useReducedMotion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { Badge } from "@/components/ui/badge";
import { chartAnimation } from "@/lib/motion";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Users } from "lucide-react";

interface AgentPerformanceProps {
  ticketsByAgent: {
    name: string;
    assigned: number;
    resolved: number;
    avgResolutionTime: number;
    slaRate: number;
    avgResponseTime: number;
  }[];
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

const tooltipStyle = {
  backgroundColor: "#171C2A",
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: "8px",
  fontSize: "12px",
  color: "#E2E8F0",
};

export function HelpdeskAgentPerformance({ ticketsByAgent }: AgentPerformanceProps) {
  const reduceMotion = useReducedMotion();
  const chartData = useMemo(
    () =>
      ticketsByAgent.slice(0, 6).map((agent) => ({
        name: agent.name.split(" ")[0],
        assigned: agent.assigned,
        resolved: agent.resolved,
      })),
    [ticketsByAgent],
  );

  return (
    <div className="space-y-3">
      <h3 className="type-section-title flex items-center gap-2">
        <Users className="h-4 w-4" />
        Rendimiento del Equipo
      </h3>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Card className="min-w-0 rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-sm font-medium text-slate-200">
                Distribución de Cargas
              </CardTitle>
              <div className="flex items-center gap-3 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden="true" />
                  Asignados
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#6366F1]" aria-hidden="true" />
                  Resueltos
                </span>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  barGap={4}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(255,255,255,0.06)"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "#CBD5E1" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#94A3B8" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: "#E2E8F0" }}
                    itemStyle={{ color: "#E2E8F0" }}
                  />
                  <Bar
                    dataKey="assigned"
                    name="Asignados"
                    fill="#94A3B8"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={!reduceMotion}
                    animationDuration={chartAnimation.duration}
                    animationEasing={chartAnimation.easing}
                    animationBegin={chartAnimation.begin}
                  />
                  <Bar
                    dataKey="resolved"
                    name="Resueltos"
                    fill="#6366F1"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={!reduceMotion}
                    animationDuration={chartAnimation.duration}
                    animationEasing={chartAnimation.easing}
                    animationBegin={chartAnimation.begin}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-slate-200">
              Productividad por Técnico
            </CardTitle>
          </CardHeader>
          <CardContent className="min-h-[280px] overflow-x-auto">
            <div className="h-[280px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-white/[0.06] hover:bg-transparent">
                    <TableHead className="min-w-[100px] text-[11px] text-slate-400">
                      Técnico
                    </TableHead>
                    <TableHead className="min-w-[50px] text-center text-[11px] text-slate-400">
                      Asig.
                    </TableHead>
                    <TableHead className="min-w-[50px] text-center text-[11px] text-slate-400">
                      Res.
                    </TableHead>
                    <TableHead className="hidden min-w-[60px] text-center text-[11px] text-slate-400 sm:table-cell">
                      T. Prom
                    </TableHead>
                    <TableHead className="hidden min-w-[80px] text-center text-[11px] text-slate-400 sm:table-cell">
                      T. Resp.
                    </TableHead>
                    <TableHead className="hidden min-w-[80px] text-right text-[11px] text-slate-400 sm:table-cell">
                      SLA Res.
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ticketsByAgent.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-slate-400">
                        Sin datos de agentes
                      </TableCell>
                    </TableRow>
                  ) : (
                    ticketsByAgent.map((agent, index) => (
                      <TableRow
                        key={index}
                        className="border-white/[0.04] hover:bg-white/[0.03]"
                      >
                        <TableCell className="text-sm font-medium text-slate-200">
                          {agent.name}
                        </TableCell>
                        <TableCell className="text-center text-slate-300 tabular-nums">
                          <AnimatedNumber value={agent.assigned} className="tabular-nums" />
                        </TableCell>
                        <TableCell className="text-center">
                          <Badge
                            variant="secondary"
                            className="bg-white/[0.06] text-slate-200 tabular-nums hover:bg-white/[0.06]"
                          >
                            <AnimatedNumber value={agent.resolved} className="tabular-nums" />
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden text-center text-sm text-slate-300 tabular-nums sm:table-cell">
                          {agent.avgResolutionTime}h
                        </TableCell>
                        <TableCell className="hidden text-center text-sm text-slate-300 tabular-nums sm:table-cell">
                          {formatMinutes(agent.avgResponseTime)}
                        </TableCell>
                        <TableCell className="hidden text-right sm:table-cell">
                          <div className="flex items-center justify-end gap-2">
                            <div
                              className="h-1.5 w-12 overflow-hidden rounded-full bg-white/[0.06] sm:w-16"
                              role="progressbar"
                              aria-label={`SLA de resolución de ${agent.name}`}
                              aria-valuemin={0}
                              aria-valuemax={100}
                              aria-valuenow={Math.round(agent.slaRate)}
                            >
                              <div
                                key={`${agent.name}-${agent.slaRate}`}
                                className="bar-grow h-full w-full origin-left rounded-full bg-[#6366F1]"
                                style={
                                  {
                                    "--bar-scale": Math.min(
                                      1,
                                      Math.max(0, agent.slaRate / 100),
                                    ),
                                  } as CSSProperties
                                }
                              />
                            </div>
                            <AnimatedNumber
                              value={agent.slaRate}
                              suffix="%"
                              className="text-xs font-medium text-slate-300 tabular-nums"
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

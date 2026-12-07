import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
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

// Helper to format minutes into readable time
const formatMinutes = (minutes: number): string => {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
};

const COLORS = ["#3b82f6", "#22c55e", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4"];

export function HelpdeskAgentPerformance({ ticketsByAgent }: AgentPerformanceProps) {
  const chartData = ticketsByAgent.slice(0, 6).map((agent, index) => ({
    name: agent.name.split(" ")[0], // First name only for chart
    assigned: agent.assigned,
    resolved: agent.resolved,
    color: COLORS[index % COLORS.length],
  }));

  return (
    <div className="space-y-4">
      <h3 className="text-base md:text-lg font-semibold flex items-center gap-2">
        <Users className="h-5 w-5" />
        Rendimiento del Equipo
      </h3>

      <div className="grid gap-3 md:gap-4 grid-cols-1 lg:grid-cols-2">
        {/* Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Distribución de Cargas</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="assigned" name="Asignados" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" name="Resueltos" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Productividad por Técnico</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <div className="max-h-[300px] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[100px]">Técnico</TableHead>
                    <TableHead className="text-center min-w-[50px]">Asig.</TableHead>
                    <TableHead className="text-center min-w-[50px]">Res.</TableHead>
                    <TableHead className="text-center min-w-[60px] hidden sm:table-cell">
                      T. Prom
                    </TableHead>
                    <TableHead className="text-center min-w-[80px] hidden sm:table-cell">
                      SLA Resp.
                    </TableHead>
                    <TableHead className="text-right min-w-[80px] hidden sm:table-cell">
                      SLA Res.
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ticketsByAgent.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground">
                        Sin datos de agentes
                      </TableCell>
                    </TableRow>
                  ) : (
                    ticketsByAgent.map((agent, index) => (
                      <TableRow key={index}>
                        <TableCell className="font-medium text-sm">{agent.name}</TableCell>
                        <TableCell className="text-center">{agent.assigned}</TableCell>
                        <TableCell className="text-center">
                          <Badge variant="secondary">{agent.resolved}</Badge>
                        </TableCell>
                        <TableCell className="text-center text-sm hidden sm:table-cell">
                          {agent.avgResolutionTime}h
                        </TableCell>
                        <TableCell className="text-center text-sm hidden sm:table-cell">
                          {formatMinutes(agent.avgResponseTime)}
                        </TableCell>
                        <TableCell className="text-right hidden sm:table-cell">
                          <div className="flex items-center justify-end gap-2">
                            <Progress value={agent.slaRate} className="w-12 sm:w-16 h-2" />
                            <span className="text-xs font-medium">{agent.slaRate}%</span>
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

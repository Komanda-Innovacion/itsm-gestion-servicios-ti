import React from "react";
import { Printer, Package, AlertTriangle, CheckCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TonerKPICardsProps {
  records: any[];
  isLoading?: boolean;
}

const TonerKPICards: React.FC<TonerKPICardsProps> = ({ records, isLoading }) => {
  const stats = React.useMemo(() => {
    const total = records.length;
    const enStock = records.filter((r) => r.status === "en_stock").length;
    const instalados = records.filter((r) => r.status === "instalado").length;
    const agotados = records.filter((r) => r.status === "agotado").length;

    const totalCost = records.reduce((sum, r) => sum + (r.toner_cost || 0), 0);
    const avgYield =
      records.filter((r) => r.calculated_yield).length > 0
        ? records.reduce((sum, r) => sum + (r.calculated_yield || 0), 0) /
          records.filter((r) => r.calculated_yield).length
        : 0;

    return { total, enStock, instalados, agotados, totalCost, avgYield };
  }, [records]);

  const kpis = [
    {
      title: "Total Tóners",
      value: stats.total,
      icon: Package,
      color: "text-primary",
      bgColor: "bg-primary/10",
    },
    {
      title: "En Stock",
      value: stats.enStock,
      icon: CheckCircle,
      color: "text-emerald-500",
      bgColor: "bg-emerald-500/10",
    },
    {
      title: "Instalados",
      value: stats.instalados,
      icon: Printer,
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
    },
    {
      title: "Agotados",
      value: stats.agotados,
      icon: AlertTriangle,
      color: "text-amber-500",
      bgColor: "bg-amber-500/10",
    },
  ];

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <Card key={i} className="animate-pulse">
            <CardContent className="p-4">
              <div className="h-4 w-20 bg-muted rounded mb-2" />
              <div className="h-8 w-16 bg-muted rounded" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {kpis.map((kpi, index) => (
        <Card
          key={kpi.title}
          className="card-hover group animate-fade-in"
          style={{ animationDelay: `${index * 50}ms` }}
        >
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground font-medium">{kpi.title}</p>
                <p className="text-2xl font-bold mt-1 tabular-nums">{kpi.value}</p>
              </div>
              <div
                className={cn(
                  "h-10 w-10 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110",
                  kpi.bgColor,
                )}
              >
                <kpi.icon className={cn("h-5 w-5", kpi.color)} />
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default TonerKPICards;

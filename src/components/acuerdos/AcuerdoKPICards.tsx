import { Card, CardContent } from "@/components/ui/card";
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  TrendingUp,
} from "lucide-react";
import type { AcuerdoDashboardData } from "@/types/acuerdos";

interface AcuerdoKPICardsProps {
  data: AcuerdoDashboardData;
}

export function AcuerdoKPICards({ data }: AcuerdoKPICardsProps) {
  const cards = [
    {
      title: "Total Acuerdos",
      value: data.total,
      icon: FileText,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
    {
      title: "Pendientes",
      value: data.pendientes,
      icon: Clock,
      color: "text-yellow-500",
      bg: "bg-yellow-500/10",
    },
    {
      title: "En Proceso",
      value: data.en_proceso,
      icon: TrendingUp,
      color: "text-indigo-500",
      bg: "bg-indigo-500/10",
    },
    {
      title: "Completados",
      value: data.completados,
      icon: CheckCircle2,
      color: "text-green-500",
      bg: "bg-green-500/10",
    },
    {
      title: "Vencidos",
      value: data.vencidos,
      icon: AlertTriangle,
      color: "text-red-500",
      bg: "bg-red-500/10",
    },
    {
      title: "Próximos a vencer",
      value: data.proximos_vencer,
      icon: AlertCircle,
      color: "text-orange-500",
      bg: "bg-orange-500/10",
    },
  ];

  return (
    <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <Card key={card.title}>
          <CardContent className="p-4 flex flex-col items-center gap-2">
            <div className={`p-2 rounded-full ${card.bg}`}>
              <card.icon className={`h-5 w-5 ${card.color}`} />
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold">{card.value}</p>
              <p className="text-xs text-muted-foreground">{card.title}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

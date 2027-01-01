import {
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  TrendingUp,
} from "lucide-react";
import type { AcuerdoDashboardData } from "@/types/acuerdos";
import { cn } from "@/lib/utils";
import { GESTION_CARD } from "@/components/gestion/gestionStyles";

interface AcuerdoKPICardsProps {
  data: AcuerdoDashboardData;
}

const CARD_ICON = "flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.06]";

export function AcuerdoKPICards({ data }: AcuerdoKPICardsProps) {
  const cards = [
    {
      title: "Total acuerdos",
      value: data.total,
      icon: FileText,
      color: "text-slate-300",
      bg: "bg-white/[0.06]",
    },
    {
      title: "Pendientes",
      value: data.pendientes,
      icon: Clock,
      color: "text-slate-300",
      bg: "bg-white/[0.06]",
    },
    {
      title: "En proceso",
      value: data.en_proceso,
      icon: TrendingUp,
      color: "text-indigo-300",
      bg: "bg-indigo-500/10",
    },
    {
      title: "Completados",
      value: data.completados,
      icon: CheckCircle2,
      color: "text-emerald-300",
      bg: "bg-emerald-500/10",
    },
    {
      title: "Vencidos",
      value: data.vencidos,
      icon: AlertTriangle,
      color: "text-rose-300",
      bg: "bg-rose-500/10",
    },
    {
      title: "Próximos a vencer",
      value: data.proximos_vencer,
      icon: AlertCircle,
      color: "text-amber-300",
      bg: "bg-amber-500/10",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <div key={card.title} className={cn(GESTION_CARD, "p-3.5")}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium text-slate-400">{card.title}</p>
            <div className={cn(CARD_ICON, card.bg)}>
              <card.icon className={cn("h-3.5 w-3.5", card.color)} />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-100 tabular-nums">
            {card.value}
          </p>
        </div>
      ))}
    </div>
  );
}

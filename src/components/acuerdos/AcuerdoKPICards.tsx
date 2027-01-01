import type { AcuerdoDashboardData } from "@/types/acuerdos";
import { cn } from "@/lib/utils";
import { GESTION_CARD } from "@/components/gestion/gestionStyles";

interface AcuerdoKPICardsProps {
  data: AcuerdoDashboardData;
}

export function AcuerdoKPICards({ data }: AcuerdoKPICardsProps) {
  const pctCumplimiento =
    data.total > 0 ? Math.round((data.completados / data.total) * 100) : 0;

  const cards = [
    {
      title: "Total acuerdos",
      value: data.total,
      dot: "bg-slate-500",
      valueClass: "text-slate-100",
    },
    {
      title: "% Cumplimiento",
      value: `${pctCumplimiento}%`,
      dot: "bg-slate-300",
      valueClass: "text-slate-100",
    },
    {
      title: "Vencidos",
      value: data.vencidos,
      dot: "bg-rose-400",
      valueClass: "text-rose-300",
    },
    {
      title: "Próximos a vencer",
      value: data.proximos_vencer,
      dot: "bg-amber-400",
      valueClass: "text-amber-300",
    },
    {
      title: "Pendientes",
      value: data.pendientes,
      dot: "bg-indigo-400",
      valueClass: "text-indigo-300",
    },
    {
      title: "Completados",
      value: data.completados,
      dot: "bg-emerald-400",
      valueClass: "text-emerald-300",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => (
        <div key={card.title} className={cn(GESTION_CARD, "p-3.5")}>
          <div className="flex items-center gap-1.5">
            <span className={cn("h-1.5 w-1.5 rounded-full", card.dot)} />
            <p className="text-[11px] font-medium text-slate-400">{card.title}</p>
          </div>
          <p
            className={cn(
              "mt-2 text-2xl font-semibold tracking-tight tabular-nums",
              card.valueClass,
            )}
          >
            {card.value}
          </p>
        </div>
      ))}
    </div>
  );
}

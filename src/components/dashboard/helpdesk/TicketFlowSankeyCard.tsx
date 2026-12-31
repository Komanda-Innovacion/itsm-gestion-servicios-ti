import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface CategoryStatusFlowRow {
  category: string;
  status: string;
  count: number;
}

interface TicketFlowSankeyCardProps {
  data: CategoryStatusFlowRow[];
}

const STATUS_ORDER = ["sin_asignar", "nuevo", "abierto", "pendiente", "cerrado"] as const;

const STATUS_META: Record<string, { label: string; color: string }> = {
  sin_asignar: { label: "Sin asignar", color: "#94A3B8" },
  nuevo: { label: "Nuevo", color: "#60A5FA" },
  abierto: { label: "Abierto", color: "#F59E0B" },
  pendiente: { label: "Pendiente", color: "#FB923C" },
  cerrado: { label: "Cerrado", color: "#34D399" },
};

function statusLabel(status: string): string {
  return STATUS_META[status]?.label ?? status.replace(/_/g, " ");
}

function statusColor(status: string): string {
  return STATUS_META[status]?.color ?? "#818CF8";
}

const TicketFlowSankeyCard: React.FC<TicketFlowSankeyCardProps> = ({ data }) => {
  const { rows, statuses, total } = useMemo(() => {
    const presentStatuses = new Set(data.map((item) => item.status));
    const ordered = STATUS_ORDER.filter((status) => presentStatuses.has(status));
    const extra = Array.from(presentStatuses)
      .filter((status) => !STATUS_ORDER.includes(status as (typeof STATUS_ORDER)[number]))
      .sort();

    const categories = Array.from(new Set(data.map((item) => item.category)));
    const rows = categories
      .map((category) => {
        const counts: Record<string, number> = {};
        let rowTotal = 0;
        data.forEach((item) => {
          if (item.category !== category) return;
          counts[item.status] = (counts[item.status] ?? 0) + item.count;
          rowTotal += item.count;
        });
        return { category, counts, total: rowTotal };
      })
      .sort((a, b) => b.total - a.total);

    return {
      rows,
      statuses: [...ordered, ...extra],
      total: data.reduce((sum, item) => sum + item.count, 0),
    };
  }, [data]);

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-slate-200">Flujo de Tickets</CardTitle>
        <p className="text-xs text-slate-400">Categoría → Estado (conteos reales por ticket)</p>
      </CardHeader>
      <CardContent className="min-h-[160px]">
        {rows.length === 0 ? (
          <p className="text-xs text-slate-400">Sin datos de flujo</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/[0.06] text-left">
                  <th className="pb-2 pr-3 font-medium text-slate-400">Categoría</th>
                  {statuses.map((status) => (
                    <th
                      key={status}
                      className="whitespace-nowrap px-2 pb-2 text-right font-medium text-slate-400"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: statusColor(status) }}
                          aria-hidden="true"
                        />
                        {statusLabel(status)}
                      </span>
                    </th>
                  ))}
                  <th className="pb-2 pl-2 text-right font-medium text-slate-300">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.category}
                    className="border-b border-white/[0.04] last:border-0"
                  >
                    <td className="max-w-[220px] py-2.5 pr-3 align-top font-medium text-slate-200">
                      <span className="break-words">{row.category}</span>
                    </td>
                    {statuses.map((status) => {
                      const count = row.counts[status] ?? 0;
                      return (
                        <td
                          key={status}
                          className={cn(
                            "px-2 py-2.5 text-right tabular-nums",
                            count > 0 ? "text-slate-200" : "text-slate-600",
                          )}
                        >
                          {count}
                        </td>
                      );
                    })}
                    <td className="py-2.5 pl-2 text-right font-semibold text-slate-50 tabular-nums">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-white/[0.08]">
                  <td className="pt-2.5 pr-3 font-medium text-slate-400">Total general</td>
                  {statuses.map((status) => {
                    const count = data
                      .filter((item) => item.status === status)
                      .reduce((sum, item) => sum + item.count, 0);
                    return (
                      <td
                        key={status}
                        className="px-2 pt-2.5 text-right font-medium text-slate-300 tabular-nums"
                      >
                        {count}
                      </td>
                    );
                  })}
                  <td className="pl-2 pt-2.5 text-right font-semibold text-slate-50 tabular-nums">
                    {total}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default TicketFlowSankeyCard;

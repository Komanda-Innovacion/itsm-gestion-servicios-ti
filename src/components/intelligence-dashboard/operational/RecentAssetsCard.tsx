import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Boxes } from "lucide-react";
import { createLocalDateFromString } from "@/utils/dateUtils";
import { cn } from "@/lib/utils";
import { InfoTooltip } from "../InfoTooltip";
import { formatearEntero } from "../intelligenceFormat";

export interface RecentAssetRow {
  id?: string;
  description?: string | null;
  serial_number?: string | null;
  status?: string | null;
  created_at?: string | null;
  equipment_types?: { name?: string | null } | null;
  locations?: { name?: string | null } | null;
}

interface RecentAssetsCardProps {
  assets: RecentAssetRow[];
  isLoading: boolean;
}

const ESTADO: Record<string, string> = {
  Activo: "bg-emerald-400/10 text-emerald-200",
  Inactivo: "bg-white/[0.06] text-slate-300",
  Crítico: "bg-red-400/10 text-red-200",
  Pendiente: "bg-amber-400/10 text-amber-200",
};

function formatearFecha(valor: string | null | undefined): string {
  if (!valor) return "—";
  try {
    const parteFecha = valor.split("T")[0];
    return format(createLocalDateFromString(parteFecha), "d MMM yyyy", { locale: es });
  } catch {
    return valor;
  }
}

export function RecentAssetsCard({ assets, isLoading }: RecentAssetsCardProps) {
  return (
    <article className="ki-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="flex min-w-0 items-center gap-1.5">
          <h3 className="text-sm font-medium text-slate-200">Últimos activos agregados</h3>
          <InfoTooltip label="Explicar últimos activos agregados">
            <p className="font-medium text-slate-100">Últimos activos agregados</p>
            <p>
              Activos creados más recientemente dentro del rango de fechas seleccionado. Se
              muestran hasta cuatro registros.
            </p>
          </InfoTooltip>
        </div>
        {!isLoading && (
          <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
            {formatearEntero(assets.length)}{" "}
            {assets.length === 1 ? "activo" : "activos"}
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3 border-t border-white/[0.06] p-5" aria-hidden="true">
          {[1, 2, 3, 4].map((fila) => (
            <div key={fila} className="h-8 w-full animate-pulse rounded-lg bg-white/[0.04]" />
          ))}
        </div>
      ) : assets.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 border-t border-white/[0.06] py-12 text-center">
          <Boxes className="h-5 w-5 text-slate-500" aria-hidden="true" />
          <p className="text-sm text-slate-300">Sin activos recientes</p>
          <p className="text-xs text-slate-400">Aparecerán aquí conforme se registren activos.</p>
        </div>
      ) : (
        <div className="overflow-x-auto border-t border-white/[0.06]">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.05]">
                {["Tipo", "Descripción", "N.º de serie", "Estado", "Ubicación", "Fecha"].map(
                  (columna) => (
                    <th
                      key={columna}
                      scope="col"
                      className="px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider text-slate-400"
                    >
                      {columna}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {assets.map((asset, indice) => {
                const estado = asset.status ?? "Activo";
                return (
                  <tr
                    key={asset.id ?? `${indice}-${asset.serial_number ?? "activo"}`}
                    className="transition-colors hover:bg-white/[0.025]"
                  >
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-300">
                      {asset.equipment_types?.name || "—"}
                    </td>
                    <td className="max-w-[280px] px-5 py-3">
                      <p className="truncate text-[13px] font-medium text-slate-100" title={asset.description ?? undefined}>
                        {asset.description || "—"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <code className="rounded-md bg-white/[0.05] px-1.5 py-0.5 font-mono text-[11px] text-slate-300">
                        {asset.serial_number || "—"}
                      </code>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium",
                          ESTADO[estado] ?? "bg-white/[0.06] text-slate-300",
                        )}
                      >
                        {estado}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-400">
                      {asset.locations?.name || "—"}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-400 tabular-nums">
                      {formatearFecha(asset.created_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

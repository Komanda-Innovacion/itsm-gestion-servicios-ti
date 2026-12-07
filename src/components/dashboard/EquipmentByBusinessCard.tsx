import { Pie, PieChart, ResponsiveContainer, Cell, Tooltip } from "recharts";
import { getChartColor } from "@/utils/chartColors";

type EquipmentByBusinessProps = {
  equipmentByBusiness: {
    name: string;
    value: number;
    color: string;
  }[];
};

const EquipmentByBusinessCard: React.FC<EquipmentByBusinessProps> = ({ equipmentByBusiness }) => {
  const total = equipmentByBusiness.reduce((sum, entry) => sum + entry.value, 0);

  const customTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      const percentage = ((data.value / total) * 100).toFixed(1);

      return (
        <div className="bg-card border border-border rounded-lg shadow-md p-3 text-sm">
          <p className="font-medium text-foreground">{data.name}</p>
          <p className="text-muted-foreground text-xs mt-0.5">
            <span className="instrument-value text-xs">{data.value}</span> equipos
          </p>
          <p className="text-muted-foreground text-xs">{percentage}%</p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="instrument-panel card-hover overflow-hidden">
      <div className="instrument-panel-header">
        <span className="instrument-panel-title">Equipos por Unidad de Negocio</span>
        <span className="text-[11px] text-muted-foreground font-mono">{total} total</span>
      </div>
      <div className="p-5">
        {equipmentByBusiness.length > 0 ? (
          <>
            <div className="h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={equipmentByBusiness}
                    cx="50%"
                    cy="50%"
                    innerRadius={42}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="value"
                    strokeWidth={0}
                  >
                    {equipmentByBusiness.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color || getChartColor(index)} />
                    ))}
                  </Pie>
                  <Tooltip content={customTooltip} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 max-h-[90px] overflow-y-auto space-y-1.5">
              {equipmentByBusiness.map((entry, index) => (
                <div key={index} className="flex items-center gap-2 text-xs">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: entry.color || getChartColor(index) }}
                  />
                  <span className="text-muted-foreground truncate flex-1">{entry.name}</span>
                  <span className="instrument-value text-xs">{entry.value}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="flex h-[200px] items-center justify-center">
            <p className="text-sm text-muted-foreground">
              No hay equipos asignados a unidades de negocio
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default EquipmentByBusinessCard;

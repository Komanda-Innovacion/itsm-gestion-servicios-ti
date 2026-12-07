import { Progress } from "@/components/ui/progress";
import { getChartColor } from "@/utils/chartColors";

type EquipmentByTypeProps = {
  equipmentByType: {
    name: string;
    value: number;
    icon: React.ElementType;
    color: string;
  }[];
  totalAssets: number;
};

const EquipmentByTypeCard: React.FC<EquipmentByTypeProps> = ({ equipmentByType, totalAssets }) => {
  return (
    <div className="instrument-panel card-hover overflow-hidden">
      <div className="instrument-panel-header">
        <span className="instrument-panel-title">Equipos por Tipo</span>
        <span className="text-[11px] text-muted-foreground font-mono">{totalAssets} total</span>
      </div>
      <div className="p-5 space-y-4">
        {equipmentByType.map((item, index) => {
          const progressColor = item.color || getChartColor(index);

          return (
            <div key={item.name} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <item.icon className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="text-sm">{item.name}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="instrument-value text-sm">{item.value}</span>
                  <span className="text-[11px] text-muted-foreground font-mono">
                    {totalAssets > 0 ? ((item.value / totalAssets) * 100).toFixed(1) : 0}%
                  </span>
                </div>
              </div>
              <Progress
                value={(item.value / (totalAssets || 1)) * 100}
                className="h-1.5"
                style={
                  {
                    backgroundColor: `${progressColor}20`,
                    "--progress-foreground": progressColor,
                  } as React.CSSProperties
                }
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default EquipmentByTypeCard;

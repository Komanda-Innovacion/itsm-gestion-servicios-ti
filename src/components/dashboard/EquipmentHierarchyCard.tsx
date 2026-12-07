import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronDown, ChevronRight, Building2, Layers, Monitor } from "lucide-react";
import { cn } from "@/lib/utils";

interface HierarchyItem {
  name: string;
  count: number;
  children?: HierarchyItem[];
}

interface EquipmentHierarchyCardProps {
  data: HierarchyItem[];
}

const COLORS = [
  "#3b82f6",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#6366f1",
];

const ICONS = [Building2, Layers, Monitor];

const EquipmentHierarchyCard: React.FC<EquipmentHierarchyCardProps> = ({ data }) => {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  if (!data || data.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Jerarquía de Equipos</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Sin datos disponibles</p>
        </CardContent>
      </Card>
    );
  }

  const toggleExpand = (key: string) => {
    const newExpanded = new Set(expanded);
    if (newExpanded.has(key)) {
      newExpanded.delete(key);
    } else {
      newExpanded.add(key);
    }
    setExpanded(newExpanded);
  };

  const total = data.reduce((sum, item) => sum + item.count, 0);

  const renderNode = (item: HierarchyItem, depth: number, path: string) => {
    const key = `${path}-${item.name}`;
    const isExpanded = expanded.has(key);
    const hasChildren = item.children && item.children.length > 0;
    const color = COLORS[depth % COLORS.length];
    const percentage = total > 0 ? (item.count / total) * 100 : 0;
    const IconComponent = depth < ICONS.length ? ICONS[depth] : Layers;

    return (
      <div key={key}>
        <div
          className={cn(
            "flex items-center justify-between py-2 px-2 rounded-lg hover:bg-muted/50 transition-colors",
            hasChildren && "cursor-pointer",
          )}
          onClick={() => hasChildren && toggleExpand(key)}
          style={{ paddingLeft: `${depth * 16 + 8}px` }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {hasChildren ? (
              isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
              )
            ) : (
              <div className="w-3.5" />
            )}
            <IconComponent className="w-3.5 h-3.5 shrink-0" style={{ color }} />
            <span className="text-sm font-medium truncate">{item.name}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-sm text-muted-foreground">{item.count}</span>
            <span className="text-xs text-muted-foreground w-10 text-right">
              ({Math.round(percentage)}%)
            </span>
          </div>
        </div>
        <div
          className="h-1.5 bg-muted/30 rounded-full overflow-hidden mx-2"
          style={{ marginLeft: `${depth * 16 + 24}px` }}
        >
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${percentage}%`, backgroundColor: color }}
          />
        </div>

        {hasChildren && isExpanded && (
          <div className="border-l-2 border-muted/30 ml-6 mt-1 mb-1">
            {item.children!.map((child, childIndex) => renderNode(child, depth + 1, key))}
          </div>
        )}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-medium">Jerarquía de Equipos</CardTitle>
            <p className="text-xs text-muted-foreground">UB → Tipo de Equipo ({total} equipos)</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="max-h-[400px] overflow-y-auto">
        {data.map((item, index) => renderNode(item, 0, `root-${index}`))}
      </CardContent>
    </Card>
  );
};

export default EquipmentHierarchyCard;

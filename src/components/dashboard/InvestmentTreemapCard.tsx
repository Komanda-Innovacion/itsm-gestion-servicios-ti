import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChevronDown, ChevronRight } from "lucide-react";

interface InvestmentTreemapProps {
  data: {
    name: string;
    value: number;
    children?: { name: string; value: number }[];
  }[];
}

const COLORS = [
  "#3b82f6",
  "#8b5cf6",
  "#22c55e",
  "#f59e0b",
  "#ef4444",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
  "#f97316",
  "#6366f1",
];

function formatCurrency(value: number): string {
  if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `$${(value / 1000).toFixed(0)}K`;
  return `$${value}`;
}

const InvestmentTreemapCard: React.FC<InvestmentTreemapProps> = ({ data }) => {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  if (!data || data.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Inversión por UB</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Sin datos disponibles</p>
        </CardContent>
      </Card>
    );
  }

  const sortedData = [...data].sort((a, b) => b.value - a.value);
  const total = data.reduce((sum, item) => sum + item.value, 0);

  const toggleExpand = (name: string) => {
    const newExpanded = new Set(expanded);
    if (newExpanded.has(name)) {
      newExpanded.delete(name);
    } else {
      newExpanded.add(name);
    }
    setExpanded(newExpanded);
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Inversión por Unidad de Negocio</CardTitle>
        <p className="text-xs text-muted-foreground">
          Total: {formatCurrency(total)} (últimos 12 meses)
        </p>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {sortedData.map((ub, index) => {
            const percentage = total > 0 ? (ub.value / total) * 100 : 0;
            const color = COLORS[index % COLORS.length];
            const isExpanded = expanded.has(ub.name);
            const hasChildren = ub.children && ub.children.length > 0;

            return (
              <div key={ub.name}>
                <div
                  className={`flex items-center justify-between text-sm ${hasChildren ? "cursor-pointer hover:opacity-80" : ""}`}
                  onClick={() => hasChildren && toggleExpand(ub.name)}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {hasChildren ? (
                      isExpanded ? (
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      )
                    ) : null}
                    <span className="font-medium truncate">{ub.name}</span>
                  </div>
                  <span className="text-muted-foreground shrink-0">{formatCurrency(ub.value)}</span>
                </div>
                <div className="h-2 bg-muted/30 rounded-full overflow-hidden mt-1">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${percentage}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
                {hasChildren && isExpanded && (
                  <div className="pl-6 space-y-1 mt-1">
                    {ub.children!.slice(0, 3).map((child, childIndex) => (
                      <div key={child.name} className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground truncate">{child.name}</span>
                        <span className="text-muted-foreground">{formatCurrency(child.value)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
};

export default InvestmentTreemapCard;

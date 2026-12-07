import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

interface SankeyLink {
  source: string;
  target: string;
  value: number;
}

interface SankeyNode {
  name: string;
  color: string;
}

interface TicketFlowSankeyCardProps {
  nodes: SankeyNode[];
  links: SankeyLink[];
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
];

function FlowBar({
  sourceIndex,
  totalValue,
  maxValue,
  colors,
}: {
  sourceIndex: number;
  totalValue: number;
  maxValue: number;
  colors: string[];
}) {
  const barHeight = Math.max((totalValue / maxValue) * 100, 8);
  return (
    <div
      className="w-3 rounded-full transition-all"
      style={{
        height: `${barHeight}%`,
        backgroundColor: colors[sourceIndex % colors.length],
        opacity: 0.8,
      }}
    />
  );
}

const TicketFlowSankeyCard: React.FC<TicketFlowSankeyCardProps> = ({ nodes, links }) => {
  if (!nodes || nodes.length === 0 || !links || links.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Flujo de Tickets</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Sin datos de flujo</p>
        </CardContent>
      </Card>
    );
  }

  const maxLinkValue = Math.max(...links.map((l) => l.value));
  const totalFlow = links.reduce((s, l) => s + l.value, 0);

  const sourceLinks = new Map<string, number>();
  const targetLinks = new Map<string, number>();
  links.forEach((link) => {
    sourceLinks.set(link.source, (sourceLinks.get(link.source) || 0) + link.value);
    targetLinks.set(link.target, (targetLinks.get(link.target) || 0) + link.value);
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Flujo de Tickets</CardTitle>
        <p className="text-xs text-muted-foreground">Categoría → Agente → Estado Final</p>
      </CardHeader>
      <CardContent>
        {nodes.map((node, nodeIndex) => {
          const outgoing = sourceLinks.get(node.name) || 0;
          const incoming = targetLinks.get(node.name) || 0;
          const total = Math.max(outgoing, incoming);

          if (total === 0) return null;

          const connectedLinks = links.filter(
            (l) => l.source === node.name || l.target === node.name,
          );

          return (
            <div key={node.name} className="mb-4 last:mb-0">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <div
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: node.color || COLORS[nodeIndex % COLORS.length] }}
                  />
                  <span className="text-sm font-medium">{node.name}</span>
                </div>
                <Badge variant="outline" className="text-xs">
                  {total} tickets
                </Badge>
              </div>

              <div className="flex gap-1.5 pl-4">
                {connectedLinks.map((link, linkIndex) => {
                  const isOutgoing = link.source === node.name;
                  const proportion = total > 0 ? (link.value / total) * 100 : 0;
                  const targetNode = nodes.find(
                    (n) => n.name === (isOutgoing ? link.target : link.source),
                  );
                  const partnerColor =
                    targetNode?.color || COLORS[(nodeIndex + 1 + linkIndex) % COLORS.length];

                  return (
                    <div
                      key={`${link.source}-${link.target}`}
                      className="flex-1 group cursor-pointer"
                      style={{ maxWidth: `${proportion}%` }}
                    >
                      <div
                        className="relative h-6 rounded-md overflow-hidden transition-all group-hover:opacity-90"
                        style={{
                          backgroundColor: partnerColor,
                          opacity: 0.6 + (link.value / maxLinkValue) * 0.4,
                        }}
                      >
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-[9px] text-white font-medium drop-shadow-sm">
                            {link.value}
                          </span>
                        </div>
                      </div>
                      <p
                        className="text-[9px] text-muted-foreground text-center mt-0.5 truncate"
                        title={`${isOutgoing ? "→" : "←"} ${isOutgoing ? link.target : link.source}`}
                      >
                        {isOutgoing ? "→ " : "← "}
                        {isOutgoing ? link.target : link.source}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        <div className="text-center text-[10px] text-muted-foreground mt-2 pt-2 border-t border-muted/30">
          Flujo total: {totalFlow} tickets · El ancho representa el volumen
        </div>
      </CardContent>
    </Card>
  );
};

export default TicketFlowSankeyCard;

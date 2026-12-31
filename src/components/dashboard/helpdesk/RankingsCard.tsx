import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Trophy, TrendingUp, Package } from "lucide-react";

interface AgentRanking {
  name: string;
  resolved: number;
  slaRate: number;
  avgResolutionTime: number;
}

interface SupplierRanking {
  name: string;
  totalPurchases: number;
  totalSpent: number;
}

interface CategoryRanking {
  name: string;
  count: number;
  avgResolutionHours: number;
  slaRate: number;
}

interface RankingsCardProps {
  agentRankings: AgentRanking[];
  supplierRankings: SupplierRanking[];
  categoryRankings?: CategoryRanking[];
  /** Si el módulo de Compras está deshabilitado, su ranking no se muestra. */
  mostrarProveedores?: boolean;
}

function getRankBadge(rank: number) {
  if (rank === 1) return <Badge className="bg-amber-500">🥇</Badge>;
  if (rank === 2) return <Badge className="bg-gray-400">🥈</Badge>;
  if (rank === 3) return <Badge className="bg-amber-700">🥉</Badge>;
  return <Badge variant="outline">{rank}</Badge>;
}

const RankingsCard: React.FC<RankingsCardProps> = ({
  agentRankings = [],
  supplierRankings = [],
  categoryRankings = [],
  mostrarProveedores = true,
}) => {
  const proveedoresVisibles = mostrarProveedores ? supplierRankings : [];
  const hasData =
    agentRankings.length > 0 || proveedoresVisibles.length > 0 || categoryRankings.length > 0;

  if (!hasData) {
    return (
      <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Rankings</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="type-meta">Sin datos disponibles</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border border-white/[0.06] bg-[#131722] shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium">Rankings</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="agents" className="w-full">
          <TabsList
            className={cn("w-full grid", mostrarProveedores ? "grid-cols-3" : "grid-cols-2")}
          >
            <TabsTrigger value="agents" className="text-xs">
              <Trophy className="h-3 w-3 mr-1" />
              Agentes
            </TabsTrigger>
            {mostrarProveedores && (
              <TabsTrigger value="suppliers" className="text-xs">
                <Package className="h-3 w-3 mr-1" />
                Proveedores
              </TabsTrigger>
            )}
            <TabsTrigger value="categories" className="text-xs">
              <TrendingUp className="h-3 w-3 mr-1" />
              Categorías
            </TabsTrigger>
          </TabsList>

          <TabsContent value="agents" className="space-y-2 mt-3">
            {agentRankings.length === 0 ? (
              <p className="type-meta text-center py-4">Sin datos de agentes</p>
            ) : (
              agentRankings.map((agent, index) => (
                <div
                  key={agent.name}
                  className="flex items-center justify-between p-2 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    {getRankBadge(index + 1)}
                    <span className="text-sm font-medium truncate max-w-[120px]">{agent.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <div className="text-center">
                      <span className="font-semibold text-foreground">{agent.resolved}</span>
                      <p className="text-[10px]">Resueltos</p>
                    </div>
                    <div className="text-center">
                      <span
                        className={cn(
                          "font-semibold",
                          agent.slaRate >= 80
                            ? "text-emerald-600"
                            : agent.slaRate >= 50
                              ? "text-amber-600"
                              : "text-red-600",
                        )}
                      >
                        {agent.slaRate}%
                      </span>
                      <p className="text-[10px]">SLA</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </TabsContent>

          {mostrarProveedores && (
            <TabsContent value="suppliers" className="space-y-2 mt-3">
              {proveedoresVisibles.length === 0 ? (
                <p className="type-meta text-center py-4">
                  Sin datos de proveedores
                </p>
              ) : (
                proveedoresVisibles.map((supplier, index) => (
                  <div
                    key={supplier.name}
                    className="flex items-center justify-between p-2 rounded-lg border hover:bg-muted/50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {getRankBadge(index + 1)}
                      <span className="text-sm font-medium truncate max-w-[120px]">
                        {supplier.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <div className="text-center">
                        <span className="font-semibold text-foreground">
                          {supplier.totalPurchases}
                        </span>
                        <p className="text-[10px]">Compras</p>
                      </div>
                      <div className="text-center">
                        <span className="font-semibold text-foreground">
                          ${supplier.totalSpent.toLocaleString()}
                        </span>
                        <p className="text-[10px]">Total</p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </TabsContent>
          )}

          <TabsContent value="categories" className="space-y-2 mt-3">
            {categoryRankings.length === 0 ? (
              <p className="type-meta text-center py-4">
                Sin datos de categorías
              </p>
            ) : (
              categoryRankings.map((cat, index) => (
                <div
                  key={cat.name}
                  className="flex items-center justify-between p-2 rounded-lg border hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    {getRankBadge(index + 1)}
                    <span className="text-sm font-medium truncate max-w-[120px]">{cat.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <div className="text-center">
                      <span className="font-semibold text-foreground">{cat.count}</span>
                      <p className="text-[10px]">Tickets</p>
                    </div>
                    <div className="text-center">
                      <span className="font-semibold text-foreground">
                        {cat.avgResolutionHours}h
                      </span>
                      <p className="text-[10px]">Resolución</p>
                    </div>
                    <div className="text-center">
                      <span
                        className={cn(
                          "font-semibold",
                          cat.slaRate >= 80
                            ? "text-emerald-600"
                            : cat.slaRate >= 50
                              ? "text-amber-600"
                              : "text-red-600",
                        )}
                      >
                        {cat.slaRate}%
                      </span>
                      <p className="text-[10px]">SLA</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
};

export default RankingsCard;

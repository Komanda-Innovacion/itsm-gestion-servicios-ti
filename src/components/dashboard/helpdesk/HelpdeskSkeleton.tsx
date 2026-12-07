import React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const KPICardSkeleton: React.FC = () => (
  <Card>
    <CardHeader className="flex flex-row items-center justify-between pb-2">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-5 w-5 rounded" />
    </CardHeader>
    <CardContent>
      <Skeleton className="h-8 w-16 mb-2" />
      <Skeleton className="h-3 w-28" />
    </CardContent>
  </Card>
);

const ChartCardSkeleton: React.FC = () => (
  <Card>
    <CardHeader className="pb-2">
      <Skeleton className="h-5 w-40" />
    </CardHeader>
    <CardContent>
      <div className="flex items-end justify-center gap-3 h-[200px] pt-4">
        {[35, 55, 75, 45, 65, 85, 50, 70].map((height, i) => (
          <Skeleton
            key={i}
            className="w-6 rounded-t"
            style={{
              height: `${height}%`,
              animationDelay: `${i * 75}ms`,
            }}
          />
        ))}
      </div>
    </CardContent>
  </Card>
);

const PieChartSkeleton: React.FC = () => (
  <Card>
    <CardHeader className="pb-2">
      <Skeleton className="h-5 w-36" />
    </CardHeader>
    <CardContent className="flex items-center justify-center">
      <div className="relative h-[180px] w-[180px]">
        <Skeleton className="h-full w-full rounded-full" />
        <div className="absolute inset-8 bg-background rounded-full" />
      </div>
    </CardContent>
  </Card>
);

const TableSkeleton: React.FC = () => (
  <Card>
    <CardHeader>
      <Skeleton className="h-5 w-48" />
    </CardHeader>
    <CardContent>
      <div className="space-y-3">
        <div className="flex gap-4 border-b pb-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-4 flex-1" />
          ))}
        </div>
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="flex gap-4">
            {[1, 2, 3, 4].map((col) => (
              <Skeleton key={col} className="h-8 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </CardContent>
  </Card>
);

export const HelpdeskSkeleton: React.FC = () => (
  <div className="space-y-6 animate-fade-in">
    {/* KPIs Operativos */}
    <div className="space-y-3">
      <Skeleton className="h-5 w-32" />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <KPICardSkeleton key={i} />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <KPICardSkeleton key={i} />
        ))}
      </div>
    </div>

    {/* KPIs de Calidad */}
    <div className="space-y-3">
      <Skeleton className="h-5 w-28" />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <KPICardSkeleton key={i} />
        ))}
      </div>
    </div>

    {/* Gráficos de Categorías */}
    <div className="grid gap-4 md:grid-cols-3">
      <PieChartSkeleton />
      <PieChartSkeleton />
      <PieChartSkeleton />
    </div>

    {/* Rendimiento de Agentes */}
    <TableSkeleton />

    {/* Gráficos de Tendencias */}
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <ChartCardSkeleton />
      <ChartCardSkeleton />
      <ChartCardSkeleton />
    </div>
  </div>
);

export default HelpdeskSkeleton;

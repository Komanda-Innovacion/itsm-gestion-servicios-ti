import { Skeleton } from "@/components/ui/skeleton";

export const StatCardSkeleton: React.FC = () => (
  <div className="instrument-panel overflow-hidden">
    <div className="absolute top-0 left-0 right-0 h-0.5 bg-muted" />
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-6 w-6 rounded-lg" />
      </div>
      <Skeleton className="h-7 w-16" />
      <Skeleton className="h-3 w-28" />
    </div>
  </div>
);

export const ChartCardSkeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn("instrument-panel overflow-hidden", className)}>
    <div className="instrument-panel-header">
      <Skeleton className="h-3 w-32" />
    </div>
    <div className="p-5">
      <div className="flex items-end justify-center gap-2 h-[200px]">
        {[40, 60, 80, 50, 70, 90, 45].map((height, i) => (
          <Skeleton
            key={i}
            className="w-8 rounded-t"
            style={{ height: `${height}%`, animationDelay: `${i * 100}ms` }}
          />
        ))}
      </div>
    </div>
  </div>
);

export const TableSkeleton: React.FC = () => (
  <div className="instrument-panel overflow-hidden">
    <div className="instrument-panel-header">
      <Skeleton className="h-3 w-40" />
    </div>
    <div className="p-5 space-y-3">
      <div className="flex gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Skeleton key={i} className="h-3 flex-1" />
        ))}
      </div>
      {[1, 2, 3, 4, 5].map((row) => (
        <div key={row} className="flex gap-4">
          {[1, 2, 3, 4, 5, 6].map((col) => (
            <Skeleton key={col} className="h-8 flex-1" />
          ))}
        </div>
      ))}
    </div>
  </div>
);

import { cn } from "@/lib/utils";

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <Skeleton className="h-11 w-11 rounded-xl" />
        <div className="space-y-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-3 w-72" />
        </div>
      </div>
      <Skeleton className="h-10 w-64" />
    </div>

    <div className="space-y-6">
      <div>
        <Skeleton className="h-3 w-32 mb-3" />
        <div className="grid gap-3 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      </div>
      <div>
        <Skeleton className="h-3 w-32 mb-3" />
        <div className="grid gap-3 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>

    <div className="grid gap-4 md:grid-cols-2">
      {[1, 2].map((i) => (
        <ChartCardSkeleton key={i} />
      ))}
    </div>

    <ChartCardSkeleton />
    <TableSkeleton />
  </div>
);

export default DashboardSkeleton;

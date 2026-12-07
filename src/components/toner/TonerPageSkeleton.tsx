import React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export const TonerTableSkeleton: React.FC = () => (
  <div className="space-y-3">
    <div className="flex gap-4 p-4 bg-muted/30 rounded-lg">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <Skeleton key={i} className="h-4 flex-1" />
      ))}
    </div>
    {[1, 2, 3, 4, 5].map((row) => (
      <div key={row} className="flex gap-4 p-4 border-b">
        {[1, 2, 3, 4, 5, 6].map((col) => (
          <Skeleton key={col} className="h-8 flex-1" />
        ))}
      </div>
    ))}
  </div>
);

export const TonerFilterSkeleton: React.FC = () => (
  <div className="flex flex-col sm:flex-row gap-4 p-4 bg-muted/30 rounded-lg mb-4">
    <div className="space-y-2 min-w-[200px]">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-10 w-full" />
    </div>
    <div className="space-y-2 min-w-[150px]">
      <Skeleton className="h-4 w-16" />
      <Skeleton className="h-10 w-full" />
    </div>
  </div>
);

export const TonerPageSkeleton: React.FC = () => (
  <div className="space-y-6 animate-fade-in">
    {/* Header */}
    <div className="space-y-2">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-80" />
    </div>

    {/* KPI Cards */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <Card key={i}>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-8 w-12" />
              </div>
              <Skeleton className="h-10 w-10 rounded-lg" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>

    {/* Table Card */}
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-9 w-64" />
        </div>
      </CardHeader>
      <CardContent>
        <TonerFilterSkeleton />
        <TonerTableSkeleton />
      </CardContent>
    </Card>
  </div>
);

export default TonerPageSkeleton;

import React from "react";

const cardClass = "rounded-2xl border border-white/[0.06] bg-[#131722]";

export const HelpdeskSkeleton: React.FC = () => (
  <div
    className="space-y-4"
    role="status"
    aria-label="Cargando estadísticas de Help Desk"
  >
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className={`flex min-h-[112px] flex-col p-4 ${cardClass}`}>
          <div className="h-3 w-20 animate-pulse rounded bg-white/[0.06]" />
          <div className="mt-3 h-7 w-16 animate-pulse rounded bg-white/[0.06]" />
        </div>
      ))}
    </div>

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-hidden="true">
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className={`min-h-[300px] p-5 ${cardClass}`}>
          <div className="h-4 w-40 animate-pulse rounded bg-white/[0.06]" />
          <div className="mt-2 h-3 w-56 animate-pulse rounded bg-white/[0.06]" />
          <div className="mt-6 h-[220px] w-full animate-pulse rounded bg-white/[0.06]" />
        </div>
      ))}
    </div>
  </div>
);

export default HelpdeskSkeleton;

import { Monitor, Wifi, WifiOff, BarChart3 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { RustDeskStats } from "@/services/rustdeskService";

interface RemoteAccessHeaderProps {
  stats: RustDeskStats;
  isLoading: boolean;
}

const RemoteAccessHeader = ({ stats, isLoading }: RemoteAccessHeaderProps) => {
  const statCards = [
    {
      label: "Equipos",
      value: stats.total,
      icon: Monitor,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
    {
      label: "Con RustDesk",
      value: stats.withRustDesk,
      icon: Wifi,
      color: "text-green-500",
      bg: "bg-green-500/10",
    },
    {
      label: "Sin RustDesk",
      value: stats.withoutRustDesk,
      icon: WifiOff,
      color: "text-muted-foreground",
      bg: "bg-muted/30",
    },
    {
      label: "Cobertura",
      value: stats.total > 0 ? `${Math.round((stats.withRustDesk / stats.total) * 100)}%` : "0%",
      icon: BarChart3,
      color: "text-purple-500",
      bg: "bg-purple-500/10",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {statCards.map((card) => (
        <Card key={card.label} className="border-0 shadow-sm bg-card/50 backdrop-blur-sm">
          <CardContent className="p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <p className="text-xs sm:text-sm text-muted-foreground">{card.label}</p>
                <p className="text-xl sm:text-2xl font-bold">
                  {isLoading ? (
                    <span className="inline-block h-6 w-12 animate-pulse rounded bg-muted" />
                  ) : (
                    card.value
                  )}
                </p>
              </div>
              <div
                className={`h-9 w-9 sm:h-10 sm:w-10 rounded-lg ${card.bg} flex items-center justify-center`}
              >
                <card.icon className={`h-4 w-4 sm:h-5 sm:w-5 ${card.color}`} />
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default RemoteAccessHeader;

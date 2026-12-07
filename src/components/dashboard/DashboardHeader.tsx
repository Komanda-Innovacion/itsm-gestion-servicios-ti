import { useAuth } from "@/contexts/AuthContext";
import { RefreshCw, Radio, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import DateRangeSelector from "./DateRangeSelector";
import { DateRange } from "react-day-picker";
import { format } from "date-fns";
import { es } from "date-fns/locale";

interface DashboardHeaderProps {
  onDateChange: (range: DateRange | undefined) => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
}

const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  onDateChange,
  onRefresh,
  isRefreshing,
}) => {
  const { user, profile } = useAuth();

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Buenos días";
    if (hour < 18) return "Buenas tardes";
    return "Buenas noches";
  };

  const firstName = profile?.full_name?.split(" ")[0] || "Usuario";

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="relative">
            <div className="h-11 w-11 rounded-xl bg-signal/15 flex items-center justify-center">
              <Radio className="h-5 w-5 text-signal" />
            </div>
            <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-signal animate-signal-pulse" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2.5">
              {getGreeting()}, {firstName}
              <span className="hidden sm:inline-block h-3.5 w-[1px] bg-border" />
              <span className="text-sm font-normal text-muted-foreground hidden sm:inline">
                Panel de Control
              </span>
            </h1>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {format(new Date(), "EEEE, d 'de' MMMM 'de' yyyy", { locale: es })}
              </span>
              <span className="text-muted-foreground/40 text-xs">|</span>
              <span className="text-xs text-muted-foreground">
                Monitoreo de activos tecnológicos
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="gap-2 border-instrument-border bg-card hover:bg-muted/50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline text-xs">Actualizar</span>
          </Button>
        </div>
      </div>

      <div
        className="flex items-center justify-between border-b pb-4"
        style={{ borderColor: "hsl(var(--instrument-border))" }}
      >
        <DateRangeSelector onChange={onDateChange} />
      </div>
    </div>
  );
};

export default DashboardHeader;

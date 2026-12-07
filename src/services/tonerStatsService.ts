import { calculateTonerKPIs } from "@/services/tonerTrackingService";
import { DateRangeParams } from "@/services/assetService";
import { format } from "date-fns";

// Función para obtener estadísticas de tóner con tendencias
export const fetchTonerStatsWithTrends = async (dateRange?: DateRangeParams) => {
  // Obtener estadísticas actuales
  const currentStats = await calculateTonerKPIs(dateRange);

  if (!dateRange?.startDate || !dateRange?.endDate) {
    return {
      ...currentStats,
      avgCostPerPrintChange: null,
      totalTonerUsedChange: null,
    };
  }

  // Calcular el período anterior
  const currentStart = new Date(dateRange.startDate);
  const currentEnd = new Date(dateRange.endDate);
  const periodDuration = Math.abs(currentEnd.getTime() - currentStart.getTime());

  const previousEnd = new Date(currentStart.getTime() - 1);
  const previousStart = new Date(previousEnd.getTime() - periodDuration);

  const previousDateRange = {
    startDate: format(previousStart, "yyyy-MM-dd"),
    endDate: format(previousEnd, "yyyy-MM-dd"),
  };

  try {
    // Obtener estadísticas del período anterior
    const previousStats = await calculateTonerKPIs(previousDateRange);

    // Calcular porcentaje de cambio
    const calculatePercentageChange = (current: number, previous: number) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous) * 100;
    };

    return {
      ...currentStats,
      avgCostPerPrintChange: calculatePercentageChange(
        currentStats.avgCostPerPrint,
        previousStats.avgCostPerPrint,
      ),
      totalTonerUsedChange: calculatePercentageChange(
        currentStats.totalTonerUsed,
        previousStats.totalTonerUsed,
      ),
    };
  } catch (error) {
    console.warn("Error calculating previous toner stats:", error);
    return {
      ...currentStats,
      avgCostPerPrintChange: null,
      totalTonerUsedChange: null,
    };
  }
};

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import {
  fetchWeeklyActivityReports,
  aggregateWeeklyReport,
  exportWeeklyReport,
  getWeekRange,
  type WeeklyReportSummary,
  type ExportFormat,
} from "@/services/activityReportService";
import { toast } from "sonner";

export const useWeeklyReports = (weekStart: string, userId?: string) => {
  const { isAdmin, user } = useAuth();
  const queryClient = useQueryClient();

  // userId = 'all' -> fetch all users (admin only)
  // userId = specific ID -> fetch that user
  // userId = undefined -> fetch current user
  const effectiveUserId = userId === "all" ? undefined : userId || user?.id;

  const {
    data: dailyReports,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["weekly-reports", weekStart, userId],
    queryFn: () => fetchWeeklyActivityReports(weekStart, effectiveUserId),
    enabled: !!weekStart && (effectiveUserId !== undefined || isAdmin),
  });

  const weeklySummary = dailyReports
    ? aggregateWeeklyReport(dailyReports, weekStart, "", effectiveUserId)
    : null;

  const exportMutation = useMutation({
    mutationFn: (format: ExportFormat) => exportWeeklyReport(weeklySummary!, format),
    onSuccess: (blob, format) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const weekLabel = weekStart.replace(/-/g, "");
      const ext = format === "excel" ? "xlsx" : format;
      const userName = weeklySummary?.userName || "Equipo";
      a.download = `informe-semanal-${userName.replace(/\s+/g, "-")}-${weekLabel}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Informe exportado como ${format.toUpperCase()}`);
    },
    onError: (error: Error) => {
      toast.error("Error al exportar: " + error.message);
    },
  });

  const navigateWeek = (direction: "prev" | "next") => {
    const current = new Date(weekStart + "T12:00:00");
    const days = direction === "prev" ? -7 : 7;
    current.setDate(current.getDate() + days);
    const { weekStart: newWeekStart } = getWeekRange(current);
    return newWeekStart;
  };

  return {
    dailyReports: dailyReports || [],
    weeklySummary,
    isLoading,
    error,
    refetch,
    exportReport: exportMutation.mutate,
    isExporting: exportMutation.isPending,
    navigateWeek,
    canViewAll: isAdmin,
    currentUserId: user?.id,
  };
};

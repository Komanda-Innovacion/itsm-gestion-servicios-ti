import { supabase } from "@/integrations/supabase/client";
import { format, subMonths, parseISO, startOfMonth } from "date-fns";

export interface ForecastPoint {
  date: string;
  actual: number | null;
  predicted: number | null;
  upperBound: number | null;
  lowerBound: number | null;
}

export interface ForecastResult {
  data: ForecastPoint[];
  trend: "up" | "down" | "stable";
  changePercent: number;
  rSquared: number;
  nextMonthPrediction: number;
}

export interface AnomalyPoint {
  date: string;
  value: number;
  expectedValue: number;
  deviation: number;
  severity: "low" | "medium" | "high";
  metric: string;
}

export interface AnomalyResult {
  anomalies: AnomalyPoint[];
  totalAnomalies: number;
  averageDeviation: number;
}

function calculateLinearRegression(values: { x: number; y: number }[]) {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: 0, rSquared: 0 };

  const sumX = values.reduce((s, v) => s + v.x, 0);
  const sumY = values.reduce((s, v) => s + v.y, 0);
  const sumXY = values.reduce((s, v) => s + v.x * v.y, 0);
  const sumX2 = values.reduce((s, v) => s + v.x * v.x, 0);

  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  const ssRes = values.reduce((s, v) => s + Math.pow(v.y - (slope * v.x + intercept), 2), 0);
  const ssTot = values.reduce((s, v) => s + Math.pow(v.y - meanY, 2), 0);
  const rSquared = ssTot > 0 ? 1 - ssRes / ssTot : 0;

  return { slope, intercept, rSquared };
}

function calculateStandardError(
  values: { x: number; y: number }[],
  slope: number,
  intercept: number,
): number {
  const n = values.length;
  if (n < 3) return 0;
  const residuals = values.map((v) => Math.pow(v.y - (slope * v.x + intercept), 2));
  const sumSquaredResiduals = residuals.reduce((s, r) => s + r, 0);
  return Math.sqrt(sumSquaredResiduals / (n - 2));
}

export async function calculatePurchaseForecast(
  monthsToProject: number = 3,
): Promise<ForecastResult> {
  const twelveMonthsAgo = format(subMonths(startOfMonth(new Date()), 11), "yyyy-MM-dd");

  const { data: purchases } = await supabase
    .from("purchases")
    .select("date, total_sin_iva")
    .gte("date", twelveMonthsAgo)
    .order("date", { ascending: true });

  if (!purchases || purchases.length < 3) {
    return { data: [], trend: "stable", changePercent: 0, rSquared: 0, nextMonthPrediction: 0 };
  }

  const monthlyMap = new Map<string, number>();
  purchases.forEach((p: any) => {
    const monthKey = format(parseISO(p.date), "yyyy-MM");
    monthlyMap.set(monthKey, (monthlyMap.get(monthKey) || 0) + (p.total_sin_iva || 0));
  });

  const monthlyEntries = Array.from(monthlyMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  const values = monthlyEntries.map(([date, total], i) => ({ x: i, y: Math.round(total) }));
  const { slope, intercept, rSquared } = calculateLinearRegression(values);
  const stdError = calculateStandardError(values, slope, intercept);

  const lastX = values.length - 1;
  const result: ForecastPoint[] = monthlyEntries.map(([date, total], i) => ({
    date,
    actual: Math.round(total),
    predicted: Math.round(slope * i + intercept),
    upperBound: null,
    lowerBound: null,
  }));

  for (let i = 1; i <= monthsToProject; i++) {
    const x = lastX + i;
    const predicted = slope * x + intercept;
    const margin =
      stdError *
      1.96 *
      Math.sqrt(
        1 +
          1 / values.length +
          Math.pow(x - lastX / 2, 2) / values.reduce((s, v) => s + Math.pow(v.x - lastX / 2, 2), 0),
      );

    const nextDate = new Date(monthlyEntries[monthlyEntries.length - 1][0] + "-01");
    nextDate.setMonth(nextDate.getMonth() + i);
    const dateKey = format(nextDate, "yyyy-MM");

    result.push({
      date: dateKey,
      actual: null,
      predicted: Math.round(Math.max(0, predicted)),
      upperBound: Math.round(Math.max(0, predicted + margin)),
      lowerBound: Math.round(Math.max(0, predicted - margin)),
    });
  }

  const lastActual = values[values.length - 1]?.y || 0;
  const firstActual = values[0]?.y || 0;
  const trend: "up" | "down" | "stable" = slope > 0.05 ? "up" : slope < -0.05 ? "down" : "stable";
  const changePercent =
    firstActual > 0 ? Math.round(((lastActual - firstActual) / firstActual) * 100) : 0;

  return {
    data: result,
    trend,
    changePercent,
    rSquared: Math.round(rSquared * 100) / 100,
    nextMonthPrediction: Math.round(Math.max(0, slope * (lastX + 1) + intercept)),
  };
}

export async function detectAnomalies(
  metric: "purchases" | "tickets" | "maintenance",
): Promise<AnomalyResult> {
  const sixMonthsAgo = format(subMonths(new Date(), 6), "yyyy-MM-dd");

  let rawData: any[] = [];
  if (metric === "purchases") {
    const { data } = await supabase
      .from("purchases")
      .select("date, total_sin_iva")
      .gte("date", sixMonthsAgo)
      .order("date", { ascending: true });
    rawData = data || [];
  } else if (metric === "tickets") {
    const { data } = await supabase
      .from("tickets")
      .select("created_at")
      .gte("created_at", sixMonthsAgo)
      .order("created_at", { ascending: true });
    rawData = data || [];
  }

  if (rawData.length < 7) return { anomalies: [], totalAnomalies: 0, averageDeviation: 0 };

  const weeklyMap = new Map<string, number>();
  rawData.forEach((item: any) => {
    const date = item.date || item.created_at;
    const d = new Date(date);
    const weekStart = new Date(d);
    weekStart.setDate(d.getDate() - d.getDay());
    const weekKey = format(weekStart, "yyyy-MM-dd");
    weeklyMap.set(weekKey, (weeklyMap.get(weekKey) || 0) + 1);
  });

  const weeklyValues = Array.from(weeklyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, count]) => ({ date, value: count }));

  const mean = weeklyValues.reduce((s, w) => s + w.value, 0) / weeklyValues.length;
  const stdDev = Math.sqrt(
    weeklyValues.reduce((s, w) => s + Math.pow(w.value - mean, 2), 0) / weeklyValues.length,
  );

  const anomalies: AnomalyPoint[] = weeklyValues
    .map((w) => {
      const deviation = stdDev > 0 ? (w.value - mean) / stdDev : 0;
      const absDeviation = Math.abs(deviation);
      return {
        date: w.date,
        value: w.value,
        expectedValue: Math.round(mean),
        deviation: Math.round(deviation * 100) / 100,
        severity:
          absDeviation > 2.5
            ? ("high" as const)
            : absDeviation > 1.5
              ? ("medium" as const)
              : ("low" as const),
        metric: metric,
      };
    })
    .filter((a) => a.severity !== "low");

  const totalDeviation = anomalies.reduce((s, a) => s + Math.abs(a.deviation), 0);

  return {
    anomalies,
    totalAnomalies: anomalies.length,
    averageDeviation:
      anomalies.length > 0 ? Math.round((totalDeviation / anomalies.length) * 100) / 100 : 0,
  };
}

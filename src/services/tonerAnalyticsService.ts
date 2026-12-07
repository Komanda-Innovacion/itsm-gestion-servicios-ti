import { supabase } from "@/integrations/supabase/client";
import { startOfMonth, endOfMonth, differenceInDays, format } from "date-fns";
import { createLocalDateFromString } from "@/utils/dateUtils";

// Constante: Factor de Rendimiento para cálculo del IGE
const RENDIMIENTO_FACTOR = 1800;

export interface TonerAnalytics {
  // Resumen General
  avgCostPerPrint: number;
  monthlyCostTrend: Array<{ month: string; cost: number }>;
  totalTonersUsed: number;
  avgPrintsPerToner: number;
  costPerPrintByUnit: Array<{ unit: string; cost: number }>;

  // Unidades de Negocio
  tonersConsumedByUnit: Array<{ unit: string; count: number }>;
  efficiencyRanking: Array<{
    rank: number;
    unit: string;
    efficiencyIndex: number;
    avgPrints: number;
    costPerPrint: number;
  }>;

  // Mantenimiento y Operación
  avgDaysPerToner: number;
  avgDaysPerTonerByUnit: Array<{ unit: string; avgDays: number }>;
  tonersChangesByUnit: Array<{ unit: string; changes: number }>;
  avgReplacementTime: number;
  failureRate: number;
  theoreticalVsActualYield: number;

  // Eficiencia Financiera
  costPerPrintByPrinter: Array<{ printer: string; cost: number }>;
  yieldVariation: number;
  estimatedSavings: number;
  tonerBudgetPercentage: number;

  // IGE
  globalEfficiencyIndex: number;
}

export const calculateTonerAnalytics = async (): Promise<TonerAnalytics> => {
  try {
    // 1️⃣ Lanzar en paralelo: toner_tracking + purchases total (independientes)
    const [{ data: tonerRecords, error: tonerError }, { data: totalPurchasesData }] = await Promise.allSettled([
      supabase.from("toner_tracking").select(`
        *,
        business_units(name),
        asset:assets!toner_tracking_asset_id_fkey(description, brand, model),
        printer:assets!toner_tracking_printer_asset_id_fkey(description, brand, model),
        purchases(date, total_sin_iva)
      `),
      supabase.from("purchases").select("total_sin_iva"),
    ]);

    if (tonerError) throw tonerError;
    const records = tonerRecords ?? [];
    const totalPurchases = (totalPurchasesData ?? []) as Array<{ total_sin_iva: number | null }>;

    // Todos los registros para conteos generales
    const allRecords = records;

    // Registros con datos completos para cálculos de rendimiento
    const validRecords = records.filter(
      (r) =>
        r.toner_cost &&
        r.initial_counter !== null &&
        r.final_counter !== null &&
        r.final_counter > r.initial_counter,
    );

    // Registros agotados (usar allRecords para incluir todos)
    const depletedRecords = allRecords.filter((r) => r.status === "agotado");

    // ========== RESUMEN GENERAL ==========

    // Costo promedio por impresión
    const totalPrints = validRecords.reduce(
      (sum, r) => sum + (r.final_counter - r.initial_counter),
      0,
    );
    const totalCost = validRecords.reduce(
      (sum, r) =>
        sum + (typeof r.toner_cost === "string" ? parseFloat(r.toner_cost) : r.toner_cost),
      0,
    );
    const avgCostPerPrint = totalPrints > 0 ? totalCost / totalPrints : 0;

    // Tendencia mensual de costos - USAR TODOS LOS REGISTROS para incluir tóneres recientes
    const monthlyData: Record<string, number> = {};
    allRecords.forEach((r) => {
      // Priorizar fecha de compra, luego installation_date, finalmente created_at
      const dateToUse = r.purchases?.date || r.installation_date || r.created_at;
      if (dateToUse && r.toner_cost) {
        try {
          const parsedDate = new Date(dateToUse);
          // Verificar que la fecha es válida
          if (!isNaN(parsedDate.getTime())) {
            const month = format(parsedDate, "yyyy-MM");
            if (!monthlyData[month]) monthlyData[month] = 0;
            monthlyData[month] +=
              typeof r.toner_cost === "string" ? parseFloat(r.toner_cost) : r.toner_cost;
          }
        } catch (error) {
          console.warn("Invalid date in toner record:", dateToUse);
        }
      }
    });

    // Obtener todos los meses ordenados y tomar los últimos 12
    const sortedMonths = Object.entries(monthlyData).sort(([a], [b]) => a.localeCompare(b));

    // No aplicar slice si hay 12 o menos meses, tomar todos
    const monthsToShow = sortedMonths.length <= 12 ? sortedMonths : sortedMonths.slice(-12);

    const monthlyCostTrend = monthsToShow.map(([month, cost]) => {
      try {
        // Crear fecha del primer día del mes
        const [year, monthNum] = month.split("-");
        const date = new Date(parseInt(year), parseInt(monthNum) - 1, 1);
        return {
          month: format(date, "MMM yyyy"),
          cost,
        };
      } catch (error) {
        console.warn("Error formatting month:", month);
        return { month, cost };
      }
    });

    // Total tóners usados
    const totalTonersUsed = depletedRecords.length;

    // Promedio de impresiones por tóner
    const avgPrintsPerToner = validRecords.length > 0 ? totalPrints / validRecords.length : 0;

    // Costo por impresión por unidad
    const unitData: Record<string, { prints: number; cost: number }> = {};
    validRecords.forEach((r) => {
      const unit = r.business_units?.name || "Sin unidad";
      if (!unitData[unit]) unitData[unit] = { prints: 0, cost: 0 };
      unitData[unit].prints += r.final_counter - r.initial_counter;
      unitData[unit].cost +=
        typeof r.toner_cost === "string" ? parseFloat(r.toner_cost) : r.toner_cost;
    });

    const costPerPrintByUnit = Object.entries(unitData)
      .map(([unit, data]) => ({
        unit,
        cost: data.prints > 0 ? data.cost / data.prints : 0,
      }))
      .sort((a, b) => a.cost - b.cost);

    // ========== UNIDADES DE NEGOCIO ==========

    // Tóners consumidos por unidad (incluir TODOS los tóneres, no solo agotados)
    const unitConsumption: Record<string, number> = {};
    allRecords.forEach((r) => {
      const unit = r.business_units?.name || "Sin unidad";
      unitConsumption[unit] = (unitConsumption[unit] || 0) + 1;
    });

    const tonersConsumedByUnit = Object.entries(unitConsumption)
      .map(([unit, count]) => ({ unit, count }))
      .sort((a, b) => b.count - a.count);

    // Ranking de eficiencia usando la misma fórmula del IGE
    const unitStats: Record<string, { prints: number; cost: number; count: number }> = {};
    validRecords.forEach((r) => {
      const unit = r.business_units?.name || "Sin unidad";
      if (!unitStats[unit]) unitStats[unit] = { prints: 0, cost: 0, count: 0 };
      unitStats[unit].prints += r.final_counter - r.initial_counter;
      unitStats[unit].cost +=
        typeof r.toner_cost === "string" ? parseFloat(r.toner_cost) : r.toner_cost;
      unitStats[unit].count += 1;
    });

    const efficiencyRanking = Object.entries(unitStats)
      .map(([unit, stats]) => {
        const avgPrints = stats.count > 0 ? stats.prints / stats.count : 0;
        const avgTonerCost = stats.count > 0 ? stats.cost / stats.count : 0;
        const costPerPrint = stats.prints > 0 ? stats.cost / stats.prints : 0;

        // IGE por unidad = (Impresiones por tóner / costo del tóner) × (rendimiento real / 1800)
        const efficiencyIndex =
          avgTonerCost > 0 && avgPrints > 0
            ? (avgPrints / avgTonerCost) * (avgPrints / RENDIMIENTO_FACTOR)
            : 0;

        return { unit, efficiencyIndex, avgPrints, costPerPrint };
      })
      .sort((a, b) => b.efficiencyIndex - a.efficiencyIndex)
      .map((item, index) => ({ ...item, rank: index + 1 }));

    // ========== MANTENIMIENTO Y OPERACIÓN ==========

    // Promedio de días de duración por tóner
    const durationsInDays = depletedRecords
      .filter((r) => r.installation_date && r.depletion_date)
      .map((r) =>
        differenceInDays(
          createLocalDateFromString(r.depletion_date!),
          createLocalDateFromString(r.installation_date!),
        ),
      )
      .filter((d) => d > 0);

    const avgDaysPerToner =
      durationsInDays.length > 0
        ? durationsInDays.reduce((sum, d) => sum + d, 0) / durationsInDays.length
        : 0;

    // Promedio de días por tóner por unidad de negocio
    const daysPerUnit: Record<string, number[]> = {};
    depletedRecords
      .filter((r) => r.installation_date && r.depletion_date)
      .forEach((r) => {
        const unit = r.business_units?.name || "Sin unidad";
        const days = differenceInDays(
          createLocalDateFromString(r.depletion_date!),
          createLocalDateFromString(r.installation_date!),
        );
        if (days > 0) {
          if (!daysPerUnit[unit]) daysPerUnit[unit] = [];
          daysPerUnit[unit].push(days);
        }
      });

    const avgDaysPerTonerByUnit = Object.entries(daysPerUnit)
      .map(([unit, days]) => ({
        unit,
        avgDays: Math.round(days.reduce((s, d) => s + d, 0) / days.length),
      }))
      .sort((a, b) => b.avgDays - a.avgDays);

    // Número de cambios por unidad de negocio (usar depletedRecords para cambios reales)
    const unitChanges: Record<string, number> = {};
    depletedRecords.forEach((r) => {
      const unit = r.business_units?.name || "Sin unidad";
      unitChanges[unit] = (unitChanges[unit] || 0) + 1;
    });

    const tonersChangesByUnit = Object.entries(unitChanges)
      .map(([unit, changes]) => ({ unit, changes }))
      .sort((a, b) => b.changes - a.changes);

    // Tiempo promedio de reemplazo (calculado desde depletion_date hasta installation_date del siguiente tóner)
    const replacementTimes: number[] = [];
    const sortedByUnit = [...depletedRecords].sort((a, b) => {
      const unitCompare = (a.business_unit_id || "").localeCompare(b.business_unit_id || "");
      if (unitCompare !== 0) return unitCompare;
      return (
        createLocalDateFromString(a.depletion_date!).getTime() -
        createLocalDateFromString(b.depletion_date!).getTime()
      );
    });

    for (let i = 0; i < sortedByUnit.length - 1; i++) {
      const current = sortedByUnit[i];
      const next = sortedByUnit[i + 1];
      if (
        current.business_unit_id === next.business_unit_id &&
        current.depletion_date &&
        next.installation_date
      ) {
        const daysDiff = differenceInDays(
          createLocalDateFromString(next.installation_date),
          createLocalDateFromString(current.depletion_date),
        );
        if (daysDiff >= 0 && daysDiff <= 30) {
          // Filtrar valores razonables
          replacementTimes.push(daysDiff);
        }
      }
    }

    const avgReplacementTime =
      replacementTimes.length > 0
        ? replacementTimes.reduce((sum, t) => sum + t, 0) / replacementTimes.length
        : 0;

    // Tasa de fallas (tóneres que rindieron menos del 80% del rendimiento promedio)
    const poorPerformanceToners = validRecords.filter((r) => {
      const tonerYield = r.final_counter - r.initial_counter;
      return tonerYield < avgPrintsPerToner * 0.8;
    });
    const failureRate =
      validRecords.length > 0 ? poorPerformanceToners.length / validRecords.length : 0;

    // Rendimiento real vs teórico (usando el rendimiento teórico de 1800)
    const theoreticalVsActualYield =
      avgPrintsPerToner > 0 ? avgPrintsPerToner / RENDIMIENTO_FACTOR : 0;

    // ========== EFICIENCIA FINANCIERA ==========

    // Costo por impresión por impresora
    const printerData: Record<string, { prints: number; cost: number }> = {};
    validRecords.forEach((r) => {
      const printer = r.printer?.description || "Sin impresora";
      if (!printerData[printer]) printerData[printer] = { prints: 0, cost: 0 };
      printerData[printer].prints += r.final_counter - r.initial_counter;
      printerData[printer].cost +=
        typeof r.toner_cost === "string" ? parseFloat(r.toner_cost) : r.toner_cost;
    });

    const costPerPrintByPrinter = Object.entries(printerData)
      .map(([printer, data]) => ({
        printer,
        cost: data.prints > 0 ? data.cost / data.prints : 0,
      }))
      .sort((a, b) => a.cost - b.cost)
      .slice(0, 10);

    // Variación de rendimiento entre modelos
    const yields = validRecords.map((r) => r.final_counter - r.initial_counter);
    const avgYield = yields.reduce((sum, y) => sum + y, 0) / yields.length;
    const variance = yields.reduce((sum, y) => sum + Math.pow(y - avgYield, 2), 0) / yields.length;
    const stdDev = Math.sqrt(variance);
    const yieldVariation = avgYield > 0 ? (stdDev / avgYield) * 100 : 0;

    // Ahorro estimado por uso de tóners de alto rendimiento
    const highPerformanceToners = validRecords.filter(
      (r) => r.final_counter - r.initial_counter > avgPrintsPerToner * 1.2,
    );
    const estimatedSavings = highPerformanceToners.length * (avgCostPerPrint * 1000);

    // % del gasto total de tóner respecto al presupuesto de TI
    // Calculado como el porcentaje del costo total de tóneres del total de compras del periodo
    const totalAllPurchases = totalPurchases.reduce(
      (sum, p) => sum + (p.total_sin_iva || 0),
      0,
    );

    const tonerBudgetPercentage = totalAllPurchases > 0 ? (totalCost / totalAllPurchases) * 100 : 0;

    // ========== IGE (Índice Global de Eficiencia) ==========
    // IGE = (Impresiones por tóner / costo del tóner) × (rendimiento real / 1800)
    // Excluir la unidad de negocio "Corporativo Kyocera" del cálculo

    const recordsForIGE = validRecords.filter(
      (r) => r.business_units?.name !== "Corporativo Kyocera",
    );

    // Calcular el costo promedio por tóner (excluyendo Corporativo Kyocera)
    const avgTonerCostForIGE =
      recordsForIGE.length > 0
        ? recordsForIGE.reduce(
            (sum, r) =>
              sum + (typeof r.toner_cost === "string" ? parseFloat(r.toner_cost) : r.toner_cost),
            0,
          ) / recordsForIGE.length
        : 0;

    // Calcular el promedio de impresiones por tóner (excluyendo Corporativo Kyocera)
    const totalPrintsForIGE = recordsForIGE.reduce(
      (sum, r) => sum + (r.final_counter - r.initial_counter),
      0,
    );
    const avgPrintsPerTonerForIGE =
      recordsForIGE.length > 0 ? totalPrintsForIGE / recordsForIGE.length : 0;

    const globalEfficiencyIndex =
      avgTonerCostForIGE > 0 && avgPrintsPerTonerForIGE > 0
        ? (avgPrintsPerTonerForIGE / avgTonerCostForIGE) *
          (avgPrintsPerTonerForIGE / RENDIMIENTO_FACTOR)
        : 0;

    return {
      avgCostPerPrint,
      monthlyCostTrend,
      totalTonersUsed,
      avgPrintsPerToner,
      costPerPrintByUnit,
      tonersConsumedByUnit,
      efficiencyRanking,
      avgDaysPerToner,
      avgDaysPerTonerByUnit,
      tonersChangesByUnit,
      avgReplacementTime,
      failureRate,
      theoreticalVsActualYield,
      costPerPrintByPrinter,
      yieldVariation,
      estimatedSavings,
      tonerBudgetPercentage,
      globalEfficiencyIndex,
    };
  } catch (error) {
    console.error("Error calculating toner analytics:", error);
    throw error;
  }
};

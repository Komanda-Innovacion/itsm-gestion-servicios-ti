import { supabase } from "@/integrations/supabase/client";
import {
  startOfMonth,
  endOfMonth,
  format,
  subMonths,
  differenceInDays,
  parseISO,
  addDays,
} from "date-fns";

export interface MaintenanceAnalytics {
  operationalKPIs: {
    totalRecords: number;
    thisMonthRecords: number;
    avgDuration: number;
    totalRecordsChange: number | null;
    avgDurationChange: number | null;
    complianceRate: number;
    totalScheduled: number;
    completedScheduled: number;
    overdueCount: number;
    cancellationRate: number;
  };
  qualityIndicators: {
    healthIndex: number;
    totalItems: number;
    completedItems: number;
    itemsWithObs: number;
    itemsNA: number;
    avgLeadTime: number | null;
    avgLeadTimeChange: number | null;
  };
  monthlyTrend: { month: string; count: number; year: number; monthNum: number }[];
  scheduleComplianceTrend: {
    month: string;
    scheduled: number;
    completed: number;
    cancelled: number;
  }[];
  recordsByBusinessUnit: { unitName: string; count: number }[];
  recordsByTechnician: { techName: string; count: number; avgDuration: number }[];
  recordsByChecklist: { checklistName: string; count: number; avgDuration: number }[];
  durationDistribution: { range: string; count: number }[];
  categorySuccessRate: {
    category: string;
    total: number;
    completedRate: number;
    observationsRate: number;
    naRate: number;
  }[];
  itemsWithMostObservations: {
    itemName: string;
    category: string;
    count: number;
    total: number;
    rate: number;
  }[];
  topNoAplicaItems: { itemName: string; category: string; count: number }[];
  topAssets: { description: string; serialNumber: string; count: number; avgDuration: number }[];
  qualityTrend: { month: string; healthIndex: number }[];
}

function getMonthName(m: number): string {
  const months = [
    "Ene",
    "Feb",
    "Mar",
    "Abr",
    "May",
    "Jun",
    "Jul",
    "Ago",
    "Sep",
    "Oct",
    "Nov",
    "Dic",
  ];
  return months[m];
}

function parseSupabaseDate(dateStr: string): string {
  return dateStr?.split("T")[0] || dateStr;
}

export async function calculateMaintenanceAnalytics(filters: {
  startDate: string;
  endDate: string;
}): Promise<MaintenanceAnalytics> {
  const { startDate, endDate } = filters;

  const today = new Date();
  const tomorrow = addDays(today, 1);
  const currentStart = startOfMonth(today);
  const currentEnd = endOfMonth(today);

  const prevPeriodEnd = subMonths(currentStart, 1);
  const prevPeriodStart = startOfMonth(prevPeriodEnd);

  const prevStartStr = format(prevPeriodStart, "yyyy-MM-dd");
  const prevEndStr = format(prevPeriodEnd, "yyyy-MM-dd");
  const currentStartStr = format(currentStart, "yyyy-MM-dd");
  const currentEndStr = format(currentEnd, "yyyy-MM-dd");

  const twelveMonthsAgo = subMonths(today, 12);

  // Fetch records from last 12 months for charts, using .lt(nextDay) to include full days
  const { data: records, error: recordsError } = await supabase
    .from("maintenance_records")
    .select(`
      *,
      checklist:maintenance_checklists!inner(name),
      business_unit:business_units!inner(name),
      performed_by_profile:profiles!maintenance_records_performed_by_fkey(id, full_name),
      asset:assets(id, description, serial_number)
    `)
    .gte("performed_date", format(twelveMonthsAgo, "yyyy-MM-dd"))
    .lt("performed_date", format(tomorrow, "yyyy-MM-dd"))
    .order("performed_date", { ascending: false });

  if (recordsError) throw recordsError;

  // Fetch records for previous period (for trends)
  const { data: prevRecords } = await supabase
    .from("maintenance_records")
    .select("duration_minutes, performed_date")
    .gte("performed_date", prevStartStr)
    .lt("performed_date", format(addDays(prevPeriodEnd, 1), "yyyy-MM-dd"));

  // Fetch schedules for compliance data
  const { data: schedules, error: schedulesError } = await supabase
    .from("maintenance_schedules")
    .select(`
      *,
      records:maintenance_records(id, performed_date)
    `)
    .gte("scheduled_date", "2024-01-01");

  if (schedulesError) throw schedulesError;

  // Fetch record items for quality analysis - from ALL fetched records
  const recordIds = (records || []).map((r) => r.id);
  let recordItems: any[] = [];
  if (recordIds.length > 0) {
    const { data: items, error: itemsError } = await supabase
      .from("maintenance_record_items")
      .select(`
        *,
        checklist_item:maintenance_checklist_items!inner(
          id, title, category
        )
      `)
      .in("record_id", recordIds);

    if (itemsError) throw itemsError;
    recordItems = items || [];
  }

  // Filter records by the actual requested date range for KPIs
  const filterPeriodRecords = (records || []).filter((r) => {
    const d = parseSupabaseDate(r.performed_date);
    return d >= startDate && d <= endDate;
  });

  // Records in current calendar month
  const currentPeriodRecords = (records || []).filter((r) => {
    const d = parseSupabaseDate(r.performed_date);
    return d >= currentStartStr && d <= currentEndStr;
  });

  const prevPeriodRecords = prevRecords || [];
  const prevCount = prevPeriodRecords.length;
  const prevAvgDuration =
    prevCount > 0
      ? prevPeriodRecords.reduce((s, r) => s + (r.duration_minutes || 0), 0) /
        prevPeriodRecords.filter((r) => r.duration_minutes).length
      : 0;

  // --- KPIs ---
  const totalRecords = filterPeriodRecords.length;
  const thisMonthRecords = currentPeriodRecords.length;
  const validDurationRecords = filterPeriodRecords.filter((r) => r.duration_minutes);
  const avgDuration =
    validDurationRecords.length > 0
      ? Math.round(
          validDurationRecords.reduce((s, r) => s + r.duration_minutes!, 0) /
            validDurationRecords.length,
        )
      : 0;
  const currentAvgDuration =
    currentPeriodRecords.filter((r) => r.duration_minutes).length > 0
      ? Math.round(
          currentPeriodRecords
            .filter((r) => r.duration_minutes)
            .reduce((s, r) => s + r.duration_minutes!, 0) /
            currentPeriodRecords.filter((r) => r.duration_minutes).length,
        )
      : 0;

  const totalRecordsChange =
    prevCount > 0 ? Math.round(((totalRecords - prevCount) / prevCount) * 100) : null;
  const avgDurationChange =
    prevAvgDuration > 0
      ? Math.round(((currentAvgDuration - prevAvgDuration) / prevAvgDuration) * 100)
      : null;

  // Schedule compliance
  const totalScheduled = schedules?.length || 0;
  const completedScheduled = (schedules || []).filter(
    (s) => s.status === "completado" || (s.records && s.records.length > 0),
  ).length;
  const cancelledScheduled = (schedules || []).filter((s) => s.status === "cancelado").length;
  const todayStr = format(today, "yyyy-MM-dd");
  const overdueScheduled = (schedules || []).filter((s) => {
    if (s.status !== "pendiente") return false;
    return s.scheduled_date < todayStr;
  }).length;

  const complianceRate =
    totalScheduled > 0 ? Math.round((completedScheduled / totalScheduled) * 100) : 0;
  const cancellationRate =
    totalScheduled > 0 ? Math.round((cancelledScheduled / totalScheduled) * 100) : 0;

  // --- Quality Indicators ---
  // Use record items from the filter period only
  const filterRecordIds = new Set(filterPeriodRecords.map((r) => r.id));
  const filterRecordItems = recordItems.filter((i) => filterRecordIds.has(i.record_id));

  const totalItems = filterRecordItems.length;
  const completedItems = filterRecordItems.filter((i) => i.status === "completado").length;
  const itemsWithObs = filterRecordItems.filter((i) => i.status === "con_observaciones").length;
  const itemsNA = filterRecordItems.filter((i) => i.status === "no_aplica").length;
  const healthIndex =
    totalItems > 0 ? Math.round(((completedItems + itemsNA) / totalItems) * 100) : 0;

  // Lead time (days between scheduled_date and performed_date)
  let totalLeadDays = 0;
  let leadCount = 0;
  for (const schedule of schedules || []) {
    if (schedule.records && schedule.records.length > 0 && schedule.records[0]?.performed_date) {
      const scheduledDate = parseISO(schedule.scheduled_date);
      const performedDate = parseISO(schedule.records[0].performed_date);
      totalLeadDays += Math.abs(differenceInDays(performedDate, scheduledDate));
      leadCount++;
    }
  }
  const avgLeadTime = leadCount > 0 ? Math.round(totalLeadDays / leadCount) : null;

  const prevSchedules = (schedules || []).filter((s) => {
    const sd = s.scheduled_date?.split("T")[0];
    return sd >= prevStartStr && sd <= prevEndStr;
  });
  let prevLeadTotal = 0;
  let prevLeadCount = 0;
  for (const schedule of prevSchedules) {
    if (schedule.records && schedule.records.length > 0 && schedule.records[0]?.performed_date) {
      const scheduledDate = parseISO(schedule.scheduled_date);
      const performedDate = parseISO(schedule.records[0].performed_date);
      prevLeadTotal += Math.abs(differenceInDays(performedDate, scheduledDate));
      prevLeadCount++;
    }
  }
  const prevAvgLeadTime = prevLeadCount > 0 ? Math.round(prevLeadTotal / prevLeadCount) : 0;
  const avgLeadTimeChange =
    avgLeadTime !== null && prevAvgLeadTime > 0
      ? Math.round(((avgLeadTime - prevAvgLeadTime) / prevAvgLeadTime) * 100)
      : null;

  // --- Monthly Trend (last 12 months) ---
  const monthlyMap = new Map<string, { count: number; year: number; monthNum: number }>();
  for (let i = 11; i >= 0; i--) {
    const date = subMonths(today, i);
    const key = format(date, "yyyy-MM");
    monthlyMap.set(key, { count: 0, year: date.getFullYear(), monthNum: date.getMonth() });
  }
  for (const r of records || []) {
    const d = parseISO(r.performed_date);
    const key = format(d, "yyyy-MM");
    if (monthlyMap.has(key)) {
      monthlyMap.get(key)!.count++;
    }
  }
  const monthlyTrend = Array.from(monthlyMap.entries()).map(([key, val]) => ({
    month: `${getMonthName(val.monthNum)} ${val.year}`,
    count: val.count,
    year: val.year,
    monthNum: val.monthNum,
  }));

  // --- Schedule Compliance Trend (last 12 months) ---
  const compMap = new Map<string, { scheduled: number; completed: number; cancelled: number }>();
  for (let i = 11; i >= 0; i--) {
    const date = subMonths(today, i);
    const key = format(date, "yyyy-MM");
    compMap.set(key, { scheduled: 0, completed: 0, cancelled: 0 });
  }
  for (const s of schedules || []) {
    const d = parseISO(s.scheduled_date);
    const key = format(d, "yyyy-MM");
    if (compMap.has(key)) {
      const entry = compMap.get(key)!;
      entry.scheduled++;
      if (s.status === "completado" || (s.records && s.records.length > 0)) entry.completed++;
      else if (s.status === "cancelado") entry.cancelled++;
    }
  }
  const scheduleComplianceTrend = Array.from(compMap.entries()).map(([key, val]) => {
    const [y, m] = key.split("-");
    return {
      month: `${getMonthName(parseInt(m) - 1)} ${y}`,
      scheduled: val.scheduled,
      completed: val.completed,
      cancelled: val.cancelled,
    };
  });

  // --- Records by Business Unit (from filter period) ---
  const buMap = new Map<string, number>();
  for (const r of filterPeriodRecords) {
    const name = r.business_unit?.name || "Sin unidad";
    buMap.set(name, (buMap.get(name) || 0) + 1);
  }
  const recordsByBusinessUnit = Array.from(buMap.entries())
    .map(([unitName, count]) => ({ unitName, count }))
    .sort((a, b) => b.count - a.count);

  // --- Records by Technician (from filter period) ---
  const techMap = new Map<string, { count: number; totalDuration: number }>();
  for (const r of filterPeriodRecords) {
    const name = r.performed_by_profile?.full_name || "Sin asignar";
    const entry = techMap.get(name) || { count: 0, totalDuration: 0 };
    entry.count++;
    entry.totalDuration += r.duration_minutes || 0;
    techMap.set(name, entry);
  }
  const recordsByTechnician = Array.from(techMap.entries())
    .map(([techName, val]) => ({
      techName,
      count: val.count,
      avgDuration: val.count > 0 ? Math.round(val.totalDuration / val.count) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // --- Records by Checklist (from filter period) ---
  const checklistMap = new Map<string, { count: number; totalDuration: number }>();
  for (const r of filterPeriodRecords) {
    const name = r.checklist?.name || "Sin checklist";
    const entry = checklistMap.get(name) || { count: 0, totalDuration: 0 };
    entry.count++;
    entry.totalDuration += r.duration_minutes || 0;
    checklistMap.set(name, entry);
  }
  const recordsByChecklist = Array.from(checklistMap.entries())
    .map(([checklistName, val]) => ({
      checklistName,
      count: val.count,
      avgDuration: val.count > 0 ? Math.round(val.totalDuration / val.count) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // --- Duration Distribution (from filter period) ---
  const buckets = [
    { range: "< 15 min", min: 0, max: 14 },
    { range: "15-30 min", min: 15, max: 30 },
    { range: "30-60 min", min: 31, max: 60 },
    { range: "1-2 hrs", min: 61, max: 120 },
    { range: "2+ hrs", min: 121, max: Infinity },
  ];
  const durationDistribution = buckets.map((b) => ({
    range: b.range,
    count: filterPeriodRecords.filter(
      (r) =>
        r.duration_minutes !== null && r.duration_minutes >= b.min && r.duration_minutes <= b.max,
    ).length,
  }));

  // --- Category Success Rate (from filter period items) ---
  const catMap = new Map<
    string,
    { total: number; completed: number; observations: number; na: number }
  >();
  for (const item of filterRecordItems) {
    const category = item.checklist_item?.category || "Sin categoría";
    const entry = catMap.get(category) || { total: 0, completed: 0, observations: 0, na: 0 };
    entry.total++;
    if (item.status === "completado") entry.completed++;
    else if (item.status === "con_observaciones") entry.observations++;
    else if (item.status === "no_aplica") entry.na++;
    catMap.set(category, entry);
  }
  const categorySuccessRate = Array.from(catMap.entries())
    .map(([category, val]) => ({
      category,
      total: val.total,
      completedRate: Math.round((val.completed / val.total) * 100),
      observationsRate: Math.round((val.observations / val.total) * 100),
      naRate: Math.round((val.na / val.total) * 100),
    }))
    .sort((a, b) => a.completedRate - b.completedRate);

  // --- Items with Most Observations (from filter period) ---
  const itemObsMap = new Map<
    string,
    { itemName: string; category: string; count: number; total: number }
  >();
  for (const item of filterRecordItems) {
    const key = item.checklist_item?.id || "unknown";
    const name = item.checklist_item?.title || "Item desconocido";
    const cat = item.checklist_item?.category || "Sin categoría";
    const entry = itemObsMap.get(key) || { itemName: name, category: cat, count: 0, total: 0 };
    entry.total++;
    if (item.status === "con_observaciones") entry.count++;
    itemObsMap.set(key, entry);
  }
  const itemsWithMostObservations = Array.from(itemObsMap.entries())
    .map(([_, val]) => ({
      ...val,
      rate: val.total > 0 ? Math.round((val.count / val.total) * 100) : 0,
    }))
    .filter((i) => i.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // --- Top No Aplica Items (from filter period) ---
  const naItemMap = new Map<string, { itemName: string; category: string; count: number }>();
  for (const item of filterRecordItems) {
    if (item.status === "no_aplica") {
      const key = item.checklist_item?.id || "unknown";
      const name = item.checklist_item?.title || "Item desconocido";
      const cat = item.checklist_item?.category || "Sin categoría";
      const entry = naItemMap.get(key) || { itemName: name, category: cat, count: 0 };
      entry.count++;
      naItemMap.set(key, entry);
    }
  }
  const topNoAplicaItems = Array.from(naItemMap.entries())
    .map(([_, val]) => val)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // --- Top Assets (from filter period) ---
  const assetMap = new Map<
    string,
    { description: string; serialNumber: string; count: number; totalDuration: number }
  >();
  for (const r of filterPeriodRecords) {
    if (r.asset) {
      const key = r.asset.id;
      const entry = assetMap.get(key) || {
        description: r.asset.description,
        serialNumber: r.asset.serial_number,
        count: 0,
        totalDuration: 0,
      };
      entry.count++;
      entry.totalDuration += r.duration_minutes || 0;
      assetMap.set(key, entry);
    }
  }
  const topAssets = Array.from(assetMap.entries())
    .map(([_, val]) => ({
      description: val.description,
      serialNumber: val.serialNumber,
      count: val.count,
      avgDuration: val.count > 0 ? Math.round(val.totalDuration / val.count) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // --- Quality Trend (by month, last 12 months) ---
  const qualityMonthMap = new Map<string, { total: number; completedOrNa: number }>();
  for (let i = 11; i >= 0; i--) {
    const date = subMonths(today, i);
    const key = format(date, "yyyy-MM");
    qualityMonthMap.set(key, { total: 0, completedOrNa: 0 });
  }
  for (const item of recordItems) {
    const record = (records || []).find((r) => r.id === item.record_id);
    if (record) {
      const d = parseISO(record.performed_date);
      const key = format(d, "yyyy-MM");
      if (qualityMonthMap.has(key)) {
        const entry = qualityMonthMap.get(key)!;
        entry.total++;
        if (item.status === "completado" || item.status === "no_aplica") {
          entry.completedOrNa++;
        }
      }
    }
  }
  const qualityTrend = Array.from(qualityMonthMap.entries()).map(([key, val]) => {
    const [y, m] = key.split("-");
    return {
      month: `${getMonthName(parseInt(m) - 1)} ${y}`,
      healthIndex: val.total > 0 ? Math.round((val.completedOrNa / val.total) * 100) : 100,
    };
  });

  return {
    operationalKPIs: {
      totalRecords,
      thisMonthRecords,
      avgDuration,
      totalRecordsChange,
      avgDurationChange,
      complianceRate,
      totalScheduled,
      completedScheduled,
      overdueCount: overdueScheduled,
      cancellationRate,
    },
    qualityIndicators: {
      healthIndex,
      totalItems,
      completedItems,
      itemsWithObs,
      itemsNA,
      avgLeadTime,
      avgLeadTimeChange,
    },
    monthlyTrend,
    scheduleComplianceTrend,
    recordsByBusinessUnit,
    recordsByTechnician,
    recordsByChecklist,
    durationDistribution,
    categorySuccessRate,
    itemsWithMostObservations,
    topNoAplicaItems,
    topAssets,
    qualityTrend,
  };
}

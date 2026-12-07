import { supabase } from "@/integrations/supabase/client";
import { auditLog } from "@/utils/auditHelper";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

export interface TonerTrackingData {
  asset_id?: string | null;
  toner_description?: string | null;
  printer_asset_id?: string;
  business_unit_id?: string;
  purchase_id?: string;
  toner_cost?: number;
  installation_date?: string;
  initial_counter?: number;
  final_counter?: number;
  depletion_date?: string;
  status?: "en_stock" | "instalado" | "agotado";
  notes?: string;
}

export const fetchTonerTrackingRecords = async (filters?: {
  businessUnitId?: string | null;
  status?: string | null;
}) => {
  let query = supabase
    .from("toner_tracking")
    .select(`
      *,
      business_units(name),
      purchases(
        invoice,
        date,
        suppliers(name)
      )
    `)
    .order("created_at", { ascending: false });

  if (filters?.businessUnitId) {
    query = query.eq("business_unit_id", filters.businessUnitId);
  }

  if (filters?.status) {
    query = query.eq("status", filters.status);
  }

  const { data, error } = await query;

  if (error) {
    console.error("Error fetching toner tracking records:", error);
    throw error;
  }

  // Transform the data to match expected format
  const transformedData =
    data?.map((record) => ({
      ...record,
      business_unit_name: record.business_units?.name || null,
      purchase_invoice: record.purchases?.invoice || null,
      purchase_date: record.purchases?.date || null,
      supplier_name: record.purchases?.suppliers?.name || null,
      calculated_yield:
        record.final_counter && record.initial_counter
          ? record.final_counter - record.initial_counter
          : null,
    })) || [];

  console.log("Fetched toner tracking records (transformed):", transformedData);
  return transformedData;
};

function transformTonerRecord(record: any) {
  return {
    ...record,
    business_unit_name: record.business_units?.name || null,
    purchase_invoice: record.purchases?.invoice || null,
    purchase_date: record.purchases?.date || null,
    supplier_name: record.purchases?.suppliers?.name || null,
    calculated_yield:
      record.final_counter && record.initial_counter
        ? record.final_counter - record.initial_counter
        : null,
  };
}

export const fetchTonerTrackingRecordsPage = async (
  filters?: {
    businessUnitId?: string | null;
    status?: string | null;
    search?: string | null;
  },
  pagination: PaginationParams = {},
): Promise<PaginatedResult<Record<string, unknown>>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("toner_tracking")
    .select(
      `
      *,
      business_units(name),
      purchases(
        invoice,
        date,
        suppliers(name)
      )
    `,
      { count: "exact" },
    )
    .order("created_at", { ascending: false });

  if (filters?.businessUnitId) {
    query = query.eq("business_unit_id", filters.businessUnitId);
  }

  if (filters?.status) {
    query = query.eq("status", filters.status);
  }

  if (filters?.search) {
    const term = `%${filters.search.trim()}%`;
    query = query.or(`toner_description.ilike.${term},notes.ilike.${term}`);
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    console.error("Error fetching toner tracking records:", error);
    throw error;
  }

  return buildPaginatedResult(
    (data ?? []).map(transformTonerRecord) as unknown as Record<string, unknown>[],
    count ?? 0,
    page,
    pageSize,
  );
};

export const createTonerTrackingRecord = async (data: TonerTrackingData) => {
  console.log("Creating toner tracking record with data:", data);

  const { data: result, error } = await supabase
    .from("toner_tracking")
    .insert([data])
    .select()
    .single();

  if (error) {
    console.error("Error creating toner tracking record:", error);
    throw error;
  }

  await auditLog.create(
    "toner",
    "toner_tracking",
    Number(result.id) || null,
    `Tóner ${data.toner_description ?? ""} → ${data.printer_asset_id}`,
    data,
  );

  console.log("Created toner tracking record:", result);
  return result;
};

export const updateTonerTrackingRecord = async (id: string, data: Partial<TonerTrackingData>) => {
  console.log("Updating toner tracking record with ID:", id, "Data:", data);

  const { data: current } = await supabase
    .from("toner_tracking")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { data: result, error } = await supabase
    .from("toner_tracking")
    .update(data)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    console.error("Error updating toner tracking record:", error);
    throw error;
  }

  if (current) {
    await auditLog.update("toner", "toner_tracking", Number(id) || null, current, result);
  }

  console.log("Updated toner tracking record:", result);
  return result;
};

export const deleteTonerTrackingRecord = async (id: string) => {
  const { data: current } = await supabase
    .from("toner_tracking")
    .select("toner_description, printer_asset_id")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("toner_tracking").delete().eq("id", id);

  if (error) {
    console.error("Error deleting toner tracking record:", error);
    throw error;
  }

  await auditLog.delete(
    "toner",
    "toner_tracking",
    Number(id) || null,
    current ? `Tóner ${current.toner_description ?? ""}` : undefined,
  );
};

export const fetchAvailableToners = async () => {
  const { data, error } = await supabase
    .from("assets")
    .select(`
      *,
      equipment_types!inner(*),
      business_units(*),
      purchases(*)
    `)
    .eq("equipment_types.name", "Tóner")
    .eq("status", "Activo")
    .not(
      "id",
      "in",
      `(
      SELECT asset_id FROM toner_tracking 
      WHERE status IN ('instalado', 'agotado')
    )`,
    );

  if (error) {
    console.error("Error fetching available toners:", error);
    throw error;
  }

  return data || [];
};

export const fetchAvailablePrinters = async () => {
  const { data, error } = await supabase
    .from("assets")
    .select(`
      *,
      equipment_types!inner(*)
    `)
    .in("equipment_types.name", ["Impresora", "Multifuncional"])
    .eq("status", "Activo");

  if (error) {
    console.error("Error fetching available printers:", error);
    throw error;
  }

  return data || [];
};

export const getLastCounterByBusinessUnit = async (businessUnitId: string) => {
  const { data, error } = await supabase
    .from("toner_tracking")
    .select("final_counter")
    .eq("business_unit_id", businessUnitId)
    .not("final_counter", "is", null)
    .order("depletion_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Error fetching last counter reading by business unit:", error);
    throw error;
  }

  return data?.final_counter || null;
};

export const getLastCounterReading = async (printerId: string) => {
  const { data, error } = await supabase
    .from("toner_tracking")
    .select("final_counter")
    .eq("printer_asset_id", printerId)
    .not("final_counter", "is", null)
    .order("depletion_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("Error fetching last counter reading:", error);
    throw error;
  }

  return data?.final_counter || null;
};

// New KPI functions
export const fetchTonerKPIs = async (dateRange?: { startDate: string; endDate: string }) => {
  try {
    let query = supabase.from("toner_tracking").select(`
        *,
        business_units(name)
      `);

    if (dateRange) {
      query = query
        .gte("installation_date", dateRange.startDate)
        .lte("installation_date", dateRange.endDate);
    }

    const { data, error } = await query;

    if (error) {
      console.error("Error fetching toner KPIs:", error);
      throw error;
    }

    console.log("Fetched toner KPI records:", data);
    return data || [];
  } catch (error) {
    console.error("Error in fetchTonerKPIs:", error);
    throw error;
  }
};

export const calculateTonerKPIs = async (dateRange?: { startDate: string; endDate: string }) => {
  try {
    const data = await fetchTonerKPIs(dateRange);
    console.log("Raw toner tracking data for KPIs:", data);

    // Transform data to include business unit names
    const transformedData = data.map((record) => ({
      ...record,
      business_unit_name: record.business_units?.name || "Sin unidad",
    }));

    console.log("Transformed toner data:", transformedData);

    // For KPI calculations, we need records with toner_cost and yield information
    const recordsForKPIs = transformedData
      .filter((record) => {
        // Must have cost
        if (!record.toner_cost || record.toner_cost <= 0) return false;

        // Must have some form of counter data to calculate yield
        const hasCounterData =
          (record.final_counter !== null && record.final_counter !== undefined) ||
          (record.initial_counter !== null && record.initial_counter !== undefined);

        return hasCounterData;
      })
      .map((record) => {
        let yield_value = 0;

        // Calculate yield based on available data
        if (record.final_counter !== null && record.final_counter !== undefined) {
          if (record.initial_counter !== null && record.initial_counter !== undefined) {
            // Both counters available
            yield_value = record.final_counter - record.initial_counter;
          } else {
            // Only final counter, assume initial was 0
            yield_value = record.final_counter;
          }
        }

        // Ensure yield is positive
        yield_value = Math.max(0, yield_value);

        return {
          ...record,
          yield: yield_value,
        };
      })
      .filter((record) => record.yield > 0); // Only include records with positive yield

    console.log("Records for KPI calculation:", recordsForKPIs);

    // Calculate total toner used in the period (count of depleted toners)
    const totalTonerUsed = transformedData.filter(
      (record) =>
        record.status === "agotado" &&
        record.depletion_date &&
        (!dateRange ||
          (record.depletion_date >= dateRange.startDate &&
            record.depletion_date <= dateRange.endDate)),
    ).length;

    if (recordsForKPIs.length === 0) {
      console.log("No valid records found for KPI calculation");
      return {
        avgPrintsByUnit: [],
        avgCostPerPrint: 0,
        costPerPrintByUnit: [],
        efficiencyRanking: [],
        totalRecords: 0,
        totalTonerUsed,
      };
    }

    // 1. Promedio de impresiones por tóner por unidad
    const printsByUnit = recordsForKPIs.reduce(
      (acc, record) => {
        const unitName = record.business_unit_name;
        if (!acc[unitName]) {
          acc[unitName] = { totalYield: 0, count: 0 };
        }
        acc[unitName].totalYield += record.yield;
        acc[unitName].count += 1;
        return acc;
      },
      {} as Record<string, { totalYield: number; count: number }>,
    );

    const avgPrintsByUnitArray = Object.entries(printsByUnit).map(([unit, data]) => ({
      unit,
      avgPrints: Math.round(data.totalYield / data.count),
      color: "#00bdd6",
    }));

    console.log("Average prints by unit:", avgPrintsByUnitArray);

    // 2. Costo promedio por impresión general
    const totalYield = recordsForKPIs.reduce((sum, record) => sum + record.yield, 0);
    const totalCost = recordsForKPIs.reduce((sum, record) => sum + (record.toner_cost || 0), 0);
    const avgCostPerPrint = totalYield > 0 ? totalCost / totalYield : 0;

    console.log(
      "Total yield:",
      totalYield,
      "Total cost:",
      totalCost,
      "Avg cost per print:",
      avgCostPerPrint,
    );

    // 3. Costo promedio por impresión por unidad de negocio
    const costByUnit = recordsForKPIs.reduce(
      (acc, record) => {
        const unitName = record.business_unit_name;
        if (!acc[unitName]) {
          acc[unitName] = { totalCost: 0, totalYield: 0 };
        }
        acc[unitName].totalCost += record.toner_cost || 0;
        acc[unitName].totalYield += record.yield;
        return acc;
      },
      {} as Record<string, { totalCost: number; totalYield: number }>,
    );

    const costPerPrintByUnitArray = Object.entries(costByUnit)
      .map(([unit, data]) => ({
        unit,
        costPerPrint: data.totalYield > 0 ? data.totalCost / data.totalYield : 0,
        color: "#ff4281",
      }))
      .filter((item) => item.costPerPrint > 0); // Only include units with valid cost per print

    console.log("Cost per print by unit:", costPerPrintByUnitArray);

    // 4. Ranking de unidades de negocio más eficientes (menor costo por impresión)
    const efficiencyRanking = costPerPrintByUnitArray
      .sort((a, b) => a.costPerPrint - b.costPerPrint)
      .map((item, index) => ({
        rank: index + 1,
        unit: item.unit,
        costPerPrint: item.costPerPrint,
        efficiency: `$${item.costPerPrint.toFixed(4)} por impresión`,
        color:
          index === 0 ? "#4caf50" : index === 1 ? "#ffc105" : index === 2 ? "#ff4281" : "#7c4dff",
      }));

    const result = {
      avgPrintsByUnit: avgPrintsByUnitArray,
      avgCostPerPrint,
      costPerPrintByUnit: costPerPrintByUnitArray,
      efficiencyRanking,
      totalRecords: recordsForKPIs.length,
      totalTonerUsed,
    };

    console.log("Final calculated KPIs:", result);
    return result;
  } catch (error) {
    console.error("Error calculating toner KPIs:", error);
    return {
      avgPrintsByUnit: [],
      avgCostPerPrint: 0,
      costPerPrintByUnit: [],
      efficiencyRanking: [],
      totalRecords: 0,
      totalTonerUsed: 0,
    };
  }
};

// New function to update toner status with automatic handling
export const updateTonerStatus = async (
  id: string,
  newStatus: "en_stock" | "instalado" | "agotado",
  additionalData?: {
    installation_date?: string;
    initial_counter?: number;
    final_counter?: number;
    printer_asset_id?: string;
    notes?: string;
  },
) => {
  console.log("Updating toner status:", { id, newStatus, additionalData });

  const updateData: Partial<TonerTrackingData> = {
    status: newStatus,
    ...additionalData,
  };

  const { data: result, error } = await supabase
    .from("toner_tracking")
    .update(updateData)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    console.error("Error updating toner status:", error);
    throw error;
  }

  console.log("Updated toner status:", result);
  return result;
};

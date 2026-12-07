import { supabase } from "@/integrations/supabase/client";
import { DateRangeParams } from "@/services/assetService";
import { getChartColor } from "@/utils/chartColors";
import { format } from "date-fns";

// Función para obtener estadísticas mensuales con rango de fechas personalizado
export const fetchMonthlyStats = async (dateRange?: DateRangeParams) => {
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  const { data: purchases, error } = await supabase
    .from("purchases")
    .select("total_sin_iva")
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) {
    console.error("Error fetching monthly stats:", error);
    throw error;
  }

  const totalInvestment =
    purchases?.reduce((sum, purchase) => sum + (purchase.total_sin_iva || 0), 0) || 0;
  const purchaseCount = purchases?.length || 0;
  const averagePurchaseCost = purchaseCount > 0 ? totalInvestment / purchaseCount : 0;

  return {
    totalInvestment,
    purchaseCount,
    averagePurchaseCost,
  };
};

// Función para obtener estadísticas con tendencias
export const fetchMonthlyStatsWithTrends = async (dateRange?: DateRangeParams) => {
  try {
    const currentStats = await fetchMonthlyStats(dateRange);

    if (!dateRange?.startDate || !dateRange?.endDate) {
      return {
        ...currentStats,
        totalInvestmentChange: null,
        purchaseCountChange: null,
        averagePurchaseCostChange: null,
      };
    }

    const currentStart = new Date(dateRange.startDate);
    const currentEnd = new Date(dateRange.endDate);
    const periodDuration = Math.abs(currentEnd.getTime() - currentStart.getTime());

    const previousEnd = new Date(currentStart.getTime() - 1);
    const previousStart = new Date(previousEnd.getTime() - periodDuration);

    const previousDateRange = {
      startDate: format(previousStart, "yyyy-MM-dd"),
      endDate: format(previousEnd, "yyyy-MM-dd"),
    };

    const previousStats = await fetchMonthlyStats(previousDateRange);

    const calculatePercentageChange = (current: number, previous: number) => {
      if (previous === 0) return current > 0 ? 100 : 0;
      return ((current - previous) / previous) * 100;
    };

    return {
      ...currentStats,
      totalInvestmentChange: calculatePercentageChange(
        currentStats.totalInvestment,
        previousStats.totalInvestment,
      ),
      purchaseCountChange: calculatePercentageChange(
        currentStats.purchaseCount,
        previousStats.purchaseCount,
      ),
      averagePurchaseCostChange: calculatePercentageChange(
        currentStats.averagePurchaseCost,
        previousStats.averagePurchaseCost,
      ),
    };
  } catch (error) {
    console.error("Error fetching monthly stats with trends:", error);
    throw error;
  }
};

// Función para obtener compras mensuales por unidad de negocio
export const fetchMonthlyPurchasesByBU = async (dateRange?: DateRangeParams) => {
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  const { data: purchases, error } = await supabase
    .from("purchases")
    .select(`
      total_sin_iva, 
      assets!inner(
        business_unit_id, 
        business_units!inner(name)
      )
    `)
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) {
    console.error("Error fetching purchases by BU:", error);
    throw error;
  }

  const buData: Record<string, { name: string; value: number; color: string }> = {};
  let colorIndex = 0;

  purchases?.forEach((purchase) => {
    if (purchase.assets && Array.isArray(purchase.assets)) {
      purchase.assets.forEach((asset) => {
        const bu = asset.business_units;
        const buId = asset.business_unit_id;

        if (bu && buId) {
          if (!buData[buId]) {
            buData[buId] = {
              name: bu.name,
              value: 0,
              color: getChartColor(colorIndex),
            };
            colorIndex++;
          }
          buData[buId].value += purchase.total_sin_iva || 0;
        }
      });
    }
  });

  return Object.values(buData);
};

// Función para obtener el gasto mensual por tipo de activo
export const fetchMonthlySpendingByAssetType = async (dateRange?: DateRangeParams) => {
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  const { data: purchases, error } = await supabase
    .from("purchases")
    .select(`
      total_sin_iva, 
      assets!inner(
        equipment_type_id, 
        equipment_types!inner(name)
      )
    `)
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) {
    console.error("Error fetching spending by asset type:", error);
    throw error;
  }

  const assetTypeData: Record<string, { name: string; value: number; color: string }> = {};
  let colorIndex = 0;

  purchases?.forEach((purchase) => {
    if (purchase.assets && Array.isArray(purchase.assets)) {
      purchase.assets.forEach((asset) => {
        const assetType = asset.equipment_types;
        const assetTypeId = asset.equipment_type_id;

        if (assetType && assetTypeId) {
          if (!assetTypeData[assetTypeId]) {
            assetTypeData[assetTypeId] = {
              name: assetType.name,
              value: 0,
              color: getChartColor(colorIndex),
            };
            colorIndex++;
          }
          assetTypeData[assetTypeId].value += purchase.total_sin_iva || 0;
        }
      });
    }
  });

  return Object.values(assetTypeData);
};

// Función para obtener la frecuencia de compras por unidad de negocio
export const fetchPurchaseFrequencyByBU = async (dateRange?: DateRangeParams) => {
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  const { data: purchases, error } = await supabase
    .from("purchases")
    .select(`
      id, 
      assets!inner(
        business_unit_id, 
        business_units!inner(name)
      )
    `)
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) {
    console.error("Error fetching purchase frequency by BU:", error);
    throw error;
  }

  const buData: Record<string, { name: string; value: number; color: string }> = {};
  let colorIndex = 0;

  purchases?.forEach((purchase) => {
    if (purchase.assets && Array.isArray(purchase.assets)) {
      purchase.assets.forEach((asset) => {
        const bu = asset.business_units;
        const buId = asset.business_unit_id;

        if (bu && buId) {
          if (!buData[buId]) {
            buData[buId] = {
              name: bu.name,
              value: 0,
              color: getChartColor(colorIndex),
            };
            colorIndex++;
          }
          buData[buId].value += 1;
        }
      });
    }
  });

  return Object.values(buData);
};

// Función para obtener las compras por proveedor
export const fetchPurchasesBySupplier = async (dateRange?: DateRangeParams) => {
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  const { data: purchases, error } = await supabase
    .from("purchases")
    .select("supplier_id, suppliers!inner(name), total_sin_iva")
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) {
    console.error("Error fetching purchases by supplier:", error);
    throw error;
  }

  const supplierData: Record<string, { name: string; value: number; color: string }> = {};
  let colorIndex = 0;

  purchases?.forEach((purchase) => {
    if (purchase.supplier_id && purchase.suppliers) {
      const supplierName = purchase.suppliers.name;
      const supplierId = purchase.supplier_id;

      if (!supplierData[supplierId]) {
        supplierData[supplierId] = {
          name: supplierName,
          value: 0,
          color: getChartColor(colorIndex),
        };
        colorIndex++;
      }

      supplierData[supplierId].value += purchase.total_sin_iva || 0;
    }
  });

  return Object.values(supplierData)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
};

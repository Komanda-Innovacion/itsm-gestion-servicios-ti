import { supabase } from "@/integrations/supabase/client";
import { DateRangeParams } from "@/services/assetService";
import { getChartColor } from "@/utils/chartColors";
import { createLocalDateFromString } from "@/utils/dateUtils";

// Función para obtener la tendencia de compras mensuales
export const fetchMonthlyPurchaseTrend = async (dateRange?: DateRangeParams) => {
  // Por defecto, mes actual
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  // Obtener todas las compras con la fecha en el rango de fechas
  const { data: purchases, error } = await supabase
    .from("purchases")
    .select("date")
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) throw error;

  // Procesar los datos para agrupar por mes
  const monthlyData: Record<string, { name: string; compras: number; mes: string }> = {};

  purchases.forEach((purchase) => {
    const purchaseDate = createLocalDateFromString(purchase.date);
    const monthYear = `${purchaseDate.getFullYear()}-${String(purchaseDate.getMonth() + 1).padStart(2, "0")}`;

    if (!monthlyData[monthYear]) {
      monthlyData[monthYear] = {
        name: monthYear,
        compras: 0,
        mes: purchaseDate.toLocaleString("default", { month: "long" }),
      };
    }
    monthlyData[monthYear].compras += 1;
  });

  // Convertir a array y ordenar por fecha
  return Object.values(monthlyData).sort((a, b) => a.name.localeCompare(b.name));
};

// Función para obtener la tendencia de inversión mensual
export const fetchMonthlyInvestmentTrend = async (dateRange?: DateRangeParams) => {
  // Por defecto, mes actual
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  // Obtener todas las compras con el total sin IVA y la fecha en el rango de fechas
  const { data: purchases, error } = await supabase
    .from("purchases")
    .select("date, total_sin_iva")
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) throw error;

  // Procesar los datos para agrupar por mes
  const monthlyData: Record<string, { name: string; inversion: number; mes: string }> = {};

  purchases.forEach((purchase) => {
    const purchaseDate = createLocalDateFromString(purchase.date);
    const monthYear = `${purchaseDate.getFullYear()}-${String(purchaseDate.getMonth() + 1).padStart(2, "0")}`;

    if (!monthlyData[monthYear]) {
      monthlyData[monthYear] = {
        name: monthYear,
        inversion: 0,
        mes: purchaseDate.toLocaleString("default", { month: "long" }),
      };
    }
    monthlyData[monthYear].inversion += purchase.total_sin_iva;
  });

  // Convertir a array y ordenar por fecha
  return Object.values(monthlyData).sort((a, b) => a.name.localeCompare(b.name));
};

// Función para obtener el porcentaje de inversión por unidad de negocio
export const fetchInvestmentPercentageByBU = async (dateRange?: DateRangeParams) => {
  // Por defecto, mes actual
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  // Obtener todas las compras con sus activos, unidades de negocio y el total sin IVA en el rango de fechas
  const { data: purchases, error } = await supabase
    .from("purchases")
    .select("total_sin_iva, assets(business_unit_id, business_units(name))")
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) throw error;

  // Procesar los datos para agrupar por unidad de negocio
  const buData: Record<string, { name: string; value: number; percentage: number; color: string }> =
    {};
  let colorIndex = 0;
  let totalInvestment = 0;

  purchases.forEach((purchase) => {
    if (purchase.assets && purchase.assets.length > 0) {
      const bu = purchase.assets[0].business_units;
      const buId = purchase.assets[0].business_unit_id;

      if (bu && buId) {
        if (!buData[buId]) {
          buData[buId] = {
            name: bu.name,
            value: 0,
            percentage: 0,
            color: getChartColor(colorIndex),
          };
          colorIndex++;
        }
        buData[buId].value += purchase.total_sin_iva;
        totalInvestment += purchase.total_sin_iva;
      }
    }
  });

  // Calcular el porcentaje de inversión para cada unidad de negocio
  Object.values(buData).forEach((bu) => {
    bu.percentage =
      totalInvestment > 0 ? Number(((bu.value / totalInvestment) * 100).toFixed(2)) : 0;
  });

  return Object.values(buData);
};

// Función para obtener el costo promedio por compra por unidad de negocio
export const fetchAvgCostPerPurchaseByBU = async (dateRange?: DateRangeParams) => {
  // Por defecto, mes actual
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  // Obtener todas las compras con sus activos, unidades de negocio y el total sin IVA en el rango de fechas
  const { data: purchases, error } = await supabase
    .from("purchases")
    .select("total_sin_iva, assets(business_unit_id, business_units(name))")
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) throw error;

  // Procesar los datos para agrupar por unidad de negocio
  const buData: Record<
    string,
    {
      name: string;
      value: number;
      totalAmount: number;
      purchaseCount: number;
      color: string;
    }
  > = {};

  let colorIndex = 0;
  let overallTotalAmount = 0;
  let overallPurchaseCount = 0;

  purchases.forEach((purchase) => {
    if (purchase.assets && purchase.assets.length > 0) {
      const bu = purchase.assets[0].business_units;
      const buId = purchase.assets[0].business_unit_id;

      if (bu && buId) {
        if (!buData[buId]) {
          buData[buId] = {
            name: bu.name,
            value: 0,
            totalAmount: 0,
            purchaseCount: 0,
            color: getChartColor(colorIndex),
          };
          colorIndex++;
        }
        buData[buId].totalAmount += purchase.total_sin_iva;
        buData[buId].purchaseCount += 1;
        overallTotalAmount += purchase.total_sin_iva;
        overallPurchaseCount += 1;
      }
    }
  });

  // Calcular el costo promedio por compra para cada unidad de negocio
  Object.values(buData).forEach((bu) => {
    bu.value = bu.purchaseCount > 0 ? bu.totalAmount / bu.purchaseCount : 0;
  });

  const businessUnits = Object.values(buData);
  const overallAverage = overallPurchaseCount > 0 ? overallTotalAmount / overallPurchaseCount : 0;

  return {
    businessUnits,
    overallAverage,
  };
};

// Función para obtener los tipos de activos más adquiridos por unidad de negocio
export const fetchAssetTypesByBU = async (dateRange?: DateRangeParams) => {
  // Por defecto, mes actual
  const currentDate = new Date();
  const startDate =
    dateRange?.startDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-01`;
  const endDate =
    dateRange?.endDate ||
    `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate()).padStart(2, "0")}`;

  // Obtener todas las compras con sus activos, unidades de negocio y tipos de equipamiento en el rango de fechas
  const { data: purchases, error } = await supabase
    .from("purchases")
    .select(
      "assets(business_unit_id, business_units(name), equipment_type_id, equipment_types(name))",
    )
    .gte("date", `${startDate}T00:00:00`)
    .lte("date", `${endDate}T23:59:59`);

  if (error) throw error;

  // Procesar los datos para agrupar por unidad de negocio y tipo de activo
  const buData: Record<string, any> = {};
  const assetTypes: Set<string> = new Set();
  const assetTypeColors: Record<string, string> = {};
  let colorIndex = 0;

  purchases.forEach((purchase) => {
    if (purchase.assets) {
      purchase.assets.forEach((asset: any) => {
        const {
          business_unit_id: buId,
          business_units: bu,
          equipment_type_id: assetTypeId,
          equipment_types: assetType,
        } = asset;

        if (bu && buId && assetType && assetTypeId) {
          const buName = bu.name;

          if (!buData[buName]) {
            buData[buName] = {
              name: buName,
            };
          }

          if (!buData[buName][assetType.name]) {
            buData[buName][assetType.name] = 0;
            assetTypes.add(assetType.name);
            if (!assetTypeColors[assetType.name]) {
              assetTypeColors[assetType.name] = getChartColor(colorIndex);
              colorIndex++;
            }
          }

          buData[buName][assetType.name] += 1;
        }
      });
    }
  });

  // Convertir a array y completar los datos faltantes
  const data = Object.values(buData).map((bu: any) => {
    assetTypes.forEach((type) => {
      if (!bu[type]) {
        bu[type] = 0;
      }
    });
    return bu;
  });

  return {
    data,
    assetTypes: Array.from(assetTypes),
    assetTypeColors,
  };
};

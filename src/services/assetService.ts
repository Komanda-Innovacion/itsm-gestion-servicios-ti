import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { HardDrive, Laptop, Printer } from "lucide-react";
import { getChartColor } from "@/utils/chartColors";
import { subDays, format } from "date-fns";
import { buildPaginatedResult, normalizePagination } from "@/lib/pagination";
import type { PaginatedResult, PaginationParams } from "@/types/pagination";

// Equipment types that are services, not assets - exclude from inventory stats
const EXCLUDED_EQUIPMENT_TYPES = ["Mantenimiento"];

// Tipo para el rango de fechas
export type DateRangeParams = {
  startDate: string;
  endDate: string;
};

export const fetchEquipmentTypes = async () => {
  const { data, error } = await supabase.from("equipment_types").select("*").order("name");

  if (error) throw error;
  return data;
};

export const fetchBusinessUnits = async () => {
  const { data, error } = await supabase.from("business_units").select("*").order("name");

  if (error) throw error;
  return data;
};

export const fetchLocations = async () => {
  const { data, error } = await supabase.from("locations").select("*").order("name");

  if (error) throw error;
  return data;
};

export const fetchAssets = async () => {
  const { data, error } = await supabase
    .from("assets")
    .select("*, equipment_types(name), business_units(name), locations(name)")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
};

export interface AssetFilters {
  equipmentTypeId?: string | null;
  businessUnitId?: string | null;
  status?: string | null;
  search?: string | null;
}

/** Consulta paginada en servidor para el listado de equipos. */
export const fetchAssetsPage = async (
  filters: AssetFilters = {},
  pagination: PaginationParams = {},
): Promise<PaginatedResult<Record<string, unknown>>> => {
  const { page, pageSize, from, to } = normalizePagination(pagination);

  let query = supabase
    .from("assets")
    .select("*, equipment_types(name), business_units(name), locations(name)", { count: "exact" });

  if (filters.equipmentTypeId) query = query.eq("equipment_type_id", filters.equipmentTypeId);
  if (filters.businessUnitId) query = query.eq("business_unit_id", filters.businessUnitId);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.search) {
    const term = `%${filters.search.trim()}%`;
    query = query.or(
      `description.ilike.${term},serial_number.ilike.${term},brand.ilike.${term},model.ilike.${term}`,
    );
  }

  const { data, error, count } = await query
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw error;

  return buildPaginatedResult(
    (data ?? []) as unknown as Record<string, unknown>[],
    count ?? 0,
    page,
    pageSize,
  );
};

export const fetchFilteredAssets = async (filters: {
  equipmentTypeId?: string | null;
  businessUnitId?: string | null;
  status?: string | null;
}) => {
  let query = supabase
    .from("assets")
    .select("*, equipment_types(name), business_units(name), locations(name)");

  // Apply filters
  if (filters.equipmentTypeId) {
    query = query.eq("equipment_type_id", filters.equipmentTypeId);
  }

  if (filters.businessUnitId) {
    query = query.eq("business_unit_id", filters.businessUnitId);
  }

  if (filters.status) {
    query = query.eq("status", filters.status);
  }

  // Order results
  query = query.order("created_at", { ascending: false });

  const { data, error } = await query;

  if (error) throw error;
  return data;
};

export const deleteAsset = async (assetId: string) => {
  const { error } = await supabase.from("assets").delete().eq("id", assetId);

  if (error) throw error;
  return true;
};

export const updateAssetStatus = async (
  assetId: string,
  status: string,
  deactivationReason?: string,
) => {
  const updateData: any = { status };

  if (status === "Inactivo" && deactivationReason) {
    updateData.deactivation_reason = deactivationReason;
    updateData.deactivation_date = nowUTC();
  } else if (status === "Activo") {
    // Si se reactiva, limpiar los campos de desactivación
    updateData.deactivation_reason = null;
    updateData.deactivation_date = null;
  }

  const { error } = await supabase.from("assets").update(updateData).eq("id", assetId);

  if (error) throw error;
  return true;
};

// Dashboard related services
export const fetchAssetStats = async () => {
  // Get IDs of excluded equipment types (services like Mantenimiento)
  const { data: excludedTypes } = await supabase
    .from("equipment_types")
    .select("id")
    .in("name", EXCLUDED_EQUIPMENT_TYPES);

  const excludedIds = (excludedTypes || []).map((t) => t.id);

  // Obtener el conteo de todos los activos agrupados por estado
  let query = supabase.from("assets").select("status").not("status", "is", null);

  if (excludedIds.length > 0) {
    query = query.not("equipment_type_id", "in", `(${excludedIds.join(",")})`);
  }

  const { data: assetsByStatus, error } = await query;

  if (error) throw error;

  // Contar los diferentes estados
  const statusCounts = assetsByStatus.reduce((acc: Record<string, number>, asset) => {
    const status = asset.status || "unknown";
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});

  const active = statusCounts["Activo"] || statusCounts["active"] || 0;
  const inactive = statusCounts["Inactivo"] || statusCounts["inactive"] || 0;
  const total = assetsByStatus.length;

  return {
    total,
    active,
    inactive,
  };
};

// Nueva función para obtener estadísticas con tendencias
export const fetchAssetStatsWithTrends = async (dateRange?: DateRangeParams) => {
  // Obtener estadísticas actuales
  const currentStats = await fetchAssetStats();

  if (!dateRange?.startDate || !dateRange?.endDate) {
    return {
      ...currentStats,
      totalChange: null,
      activeChange: null,
      inactiveChange: null,
    };
  }

  // Calcular el período anterior (mismo rango de días pero desplazado hacia atrás)
  const currentStart = new Date(dateRange.startDate);
  const currentEnd = new Date(dateRange.endDate);
  const periodDuration = Math.abs(currentEnd.getTime() - currentStart.getTime());

  const previousEnd = new Date(currentStart.getTime() - 1); // Un día antes del período actual
  const previousStart = new Date(previousEnd.getTime() - periodDuration);

  // Obtener activos del período anterior (creados hasta esa fecha)
  const { data: previousAssets, error } = await supabase
    .from("assets")
    .select("status")
    .lte("created_at", format(previousEnd, "yyyy-MM-dd"))
    .not("status", "is", null);

  if (error) {
    console.warn("Error fetching previous period assets:", error);
    return {
      ...currentStats,
      totalChange: null,
      activeChange: null,
      inactiveChange: null,
    };
  }

  // Contar estados del período anterior
  const previousStatusCounts = previousAssets.reduce((acc: Record<string, number>, asset) => {
    const status = asset.status || "unknown";
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});

  const previousActive = previousStatusCounts["Activo"] || previousStatusCounts["active"] || 0;
  const previousInactive =
    previousStatusCounts["Inactivo"] || previousStatusCounts["inactive"] || 0;
  const previousTotal = previousAssets.length;

  // Calcular porcentajes de cambio
  const calculatePercentageChange = (current: number, previous: number) => {
    if (previous === 0) return current > 0 ? 100 : 0;
    return ((current - previous) / previous) * 100;
  };

  return {
    ...currentStats,
    totalChange: calculatePercentageChange(currentStats.total, previousTotal),
    activeChange: calculatePercentageChange(currentStats.active, previousActive),
    inactiveChange: calculatePercentageChange(currentStats.inactive, previousInactive),
  };
};

export const fetchRecentAssets = async (dateRange?: DateRangeParams) => {
  let query = supabase.from("assets").select(`
      *,
      equipment_types(name),
      locations(name)
    `);

  // Si hay un rango de fechas, aplicar filtro
  if (dateRange) {
    query = query
      .gte("created_at", `${dateRange.startDate}T00:00:00`)
      .lte("created_at", `${dateRange.endDate}T23:59:59`);
  }

  query = query.order("created_at", { ascending: false }).limit(4);

  const { data, error } = await query;

  if (error) throw error;
  return data;
};

export const fetchEquipmentByType = async () => {
  // IDs de tipos de equipo excluidos (servicios, no inventario)
  const { data: excludedTypes } = await supabase
    .from("equipment_types")
    .select("id")
    .in("name", EXCLUDED_EQUIPMENT_TYPES);
  const excludedIds = (excludedTypes || []).map((t) => t.id);

  // Tipos activos ordenados por nombre (para mantener el orden de salida)
  let typesQuery = supabase
    .from("equipment_types")
    .select("id, name")
    .order("name");
  if (excludedIds.length > 0) {
    const excludedNames = EXCLUDED_EQUIPMENT_TYPES.join(",");
    typesQuery = typesQuery.not("name", "in", `(${excludedNames})`);
  }
  const { data: types } = await typesQuery;

  // Obtener todos los activos activos en una sola consulta y agrupar en memoria
  let assetsQuery = supabase
    .from("assets")
    .select("equipment_type_id, equipment_types(name)")
    .eq("status", "Activo");
  if (excludedIds.length > 0) {
    assetsQuery = assetsQuery.not("equipment_type_id", "in", `(${excludedIds.join(",")})`);
  }
  const { data: assets, error } = await assetsQuery;

  if (error) throw error;

  // Contar activos por tipo de equipo
  const counts: Record<string, number> = {};
  for (const asset of assets ?? []) {
    const typeId = asset.equipment_type_id;
    counts[typeId] = (counts[typeId] ?? 0) + 1;
  }

  // Construir resultado manteniendo el orden de los tipos y filtrando los vacíos
  const equipmentCounts = (types ?? []).map((type: any, index: number) => {
    const count = counts[type.id] ?? 0;
    if (count === 0) return null;

    const typeName = type.name;
    // Determinar icono según el nombre del tipo de equipo
    let icon: any;
    if (typeName.toLowerCase().includes("pc") || typeName.toLowerCase().includes("laptop")) {
      icon = Laptop;
    } else if (typeName.toLowerCase().includes("impresora")) {
      icon = Printer;
    } else {
      icon = HardDrive; // Icono por defecto para otros tipos de equipo
    }

    return {
      name: typeName,
      value: count,
      icon,
      color: getChartColor(index),
    };
  });

  return equipmentCounts.filter(
    (item): item is { name: string; value: number; icon: any; color: string } => item !== null,
  );
};

export const fetchEquipmentByBusiness = async () => {
  // IDs de tipos de equipo excluidos (servicios, no inventario)
  const { data: excludedTypes } = await supabase
    .from("equipment_types")
    .select("id")
    .in("name", EXCLUDED_EQUIPMENT_TYPES);
  const excludedIds = (excludedTypes || []).map((t) => t.id);

  // Unidades de negocio ordenadas por nombre
  const unitsQuery = supabase.from("business_units").select("id, name").order("name");
  const { data: units, error: unitsError } = await unitsQuery;
  if (unitsError) throw unitsError;

  // Obtener todos los activos activos en una sola consulta y agrupar en memoria
  let assetsQuery = supabase
    .from("assets")
    .select("business_unit_id, equipment_types(name)")
    .eq("status", "Activo");
  if (excludedIds.length > 0) {
    assetsQuery = assetsQuery.not("equipment_type_id", "in", `(${excludedIds.join(",")})`);
  }
  const { data: assets, error } = await assetsQuery;

  if (error) throw error;

  // Contar activos por unidad de negocio
  const counts: Record<string, number> = {};
  for (const asset of assets ?? []) {
    const unitId = asset.business_unit_id;
    counts[unitId] = (counts[unitId] ?? 0) + 1;
  }

  // Construir resultado manteniendo el orden de las unidades de negocio y filtrando los vacíos
  const businessCounts = (units ?? []).map((unit: any, index: number) => {
    const count = counts[unit.id] ?? 0;
    if (count === 0) return null;

    return {
      name: unit.name,
      value: count,
      color: getChartColor(index),
    };
  });

  return businessCounts.filter(
    (item): item is { name: string; value: number; color: string } => item !== null,
  );
};

// Fetch active assets for ticket association
export const fetchActiveAssetsForTicket = async (
  businessUnitId: string | null,
  hasGlobalAccess: boolean,
) => {
  let query = supabase
    .from("assets")
    .select(
      "id, serial_number, brand, model, description, equipment_types(name), business_units(name)",
    )
    .eq("status", "Activo")
    .order("brand");

  // If user doesn't have global access, filter by business unit
  if (!hasGlobalAccess && businessUnitId) {
    query = query.eq("business_unit_id", businessUnitId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
};

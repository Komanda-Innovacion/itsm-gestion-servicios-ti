// Re-exportar todas las funciones desde los archivos especializados
export {
  fetchMonthlyStats,
  fetchMonthlyStatsWithTrends,
  fetchMonthlyPurchasesByBU,
  fetchMonthlySpendingByAssetType,
  fetchPurchaseFrequencyByBU,
  fetchPurchasesBySupplier,
} from "./purchaseStatsService";

export {
  fetchMonthlyPurchaseTrend,
  fetchMonthlyInvestmentTrend,
  fetchInvestmentPercentageByBU,
  fetchAvgCostPerPurchaseByBU,
  fetchAssetTypesByBU,
} from "./purchaseAnalyticsService";

export {
  fetchPurchaseById,
  createPurchase,
  updatePurchase,
  fetchPurchases,
  deletePurchase,
} from "./purchaseDataService";

export type { PurchaseFilters, PaginationParams, PaginatedResponse } from "./purchaseDataService";

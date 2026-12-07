import {
  purchaseRepository,
  PurchaseFilters,
  PaginatedResponse,
} from "@/repositories/PurchaseRepository";

export const fetchPurchaseById = async (purchaseId: string) => {
  return purchaseRepository.fetchById(purchaseId);
};

export const createPurchase = async (purchaseData: any) => {
  return purchaseRepository.createWithAsset(purchaseData);
};

export const updatePurchase = async (purchaseId: string, purchaseData: any) => {
  return purchaseRepository.updateWithAsset(purchaseId, purchaseData);
};

export const deletePurchase = async (purchaseId: string) => {
  return purchaseRepository.deleteWithRelations(purchaseId);
};

export const fetchPurchases = async (
  filters?: PurchaseFilters,
  pagination?: { page?: number; pageSize?: number },
): Promise<PaginatedResponse<any>> => {
  return purchaseRepository.paginateWithFilters(
    pagination?.page || 1,
    pagination?.pageSize || 20,
    filters,
  );
};

export type { PurchaseFilters, PaginatedResponse };

export interface PaginationParams {
  page?: number;
  pageSize?: number;
}

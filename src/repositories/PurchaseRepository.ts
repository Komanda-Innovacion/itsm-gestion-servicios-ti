import { supabase } from "@/integrations/supabase/client";
import { nowUTC } from "@/config/timezone";
import { BaseRepository } from "@/repositories/BaseRepository";
import { auditLog } from "@/utils/auditHelper";

export interface PurchaseFilters {
  businessUnitId?: string;
  invoice?: string;
  supplierId?: string;
  equipmentTypeId?: string;
  startDate?: string;
  endDate?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export class PurchaseRepository extends BaseRepository<"purchases"> {
  constructor() {
    super("purchases");
  }

  async fetchById(purchaseId: string) {
    const { data, error } = await supabase
      .from("purchases")
      .select(`
        *,
        suppliers(*),
        invoice_files(*),
        assets(
          *,
          business_units(*),
          equipment_types(*),
          locations(*)
        ),
        facturas(*, factura_estados(*))
      `)
      .eq("id", purchaseId)
      .single();

    if (error) throw error;
    return data;
  }

  async createWithAsset(purchaseData: any) {
    const { data: purchase, error: purchaseError } = await supabase
      .from("purchases")
      .insert({
        date: purchaseData.date,
        invoice: purchaseData.invoice,
        supplier_id: purchaseData.supplier_id,
        total_sin_iva: purchaseData.total_sin_iva,
      })
      .select()
      .single();

    if (purchaseError) throw purchaseError;

    if (purchaseData.assets && purchaseData.assets.length > 0) {
      await this.createAssetForPurchase(purchase.id, purchaseData.assets[0]);
    }

    await auditLog.create(
      "purchases",
      "purchase",
      Number(purchase.id) || null,
      `Factura: ${purchase.invoice}`,
      { invoice: purchase.invoice, total: purchase.total_sin_iva },
    );

    return purchase;
  }

  private async createAssetForPurchase(purchaseId: string, assetData: any) {
    let locationId = null;
    if (assetData.location && assetData.location.trim() !== "") {
      const { data: existingLocation } = await supabase
        .from("locations")
        .select("id")
        .eq("name", assetData.location.trim())
        .single();

      if (existingLocation) {
        locationId = existingLocation.id;
      } else {
        const { data: newLocation, error: locationError } = await supabase
          .from("locations")
          .insert({ name: assetData.location.trim() })
          .select("id")
          .single();

        if (!locationError) {
          locationId = newLocation.id;
        }
      }
    }

    const { error: assetError } = await supabase
      .from("assets")
      .insert({
        purchase_id: purchaseId,
        description: assetData.description,
        brand: assetData.brand,
        model: assetData.model,
        serial_number: assetData.serial_number,
        equipment_type_id: assetData.equipment_type_id,
        business_unit_id: assetData.business_unit_id,
        location_id: locationId,
        tiempo_garantia: assetData.tiempo_garantia,
        status: "Activo",
        is_transferable: assetData.is_transferable ?? true,
      })
      .select()
      .single();

    if (assetError) throw assetError;
  }

  async updateWithAsset(purchaseId: string, purchaseData: any) {
    const { data: current } = await supabase
      .from("purchases")
      .select("*")
      .eq("id", purchaseId)
      .single();

    const { error: purchaseError } = await supabase
      .from("purchases")
      .update({
        date: purchaseData.date,
        invoice: purchaseData.invoice,
        supplier_id: purchaseData.supplier_id,
        total_sin_iva: purchaseData.total_sin_iva,
      })
      .eq("id", purchaseId);

    if (purchaseError) throw purchaseError;

    if (purchaseData.assets && purchaseData.assets.length > 0) {
      await this.updateAssetForPurchase(purchaseId, purchaseData.assets[0]);
    }

    const { data: updated } = await supabase
      .from("purchases")
      .select("*")
      .eq("id", purchaseId)
      .single();

    if (current && updated) {
      await auditLog.update(
        "purchases",
        "purchase",
        Number(purchaseId) || null,
        current,
        updated,
        `Factura: ${updated.invoice}`,
      );
    }
  }

  private async updateAssetForPurchase(purchaseId: string, assetData: any) {
    let locationId = null;
    if (assetData.location && assetData.location.trim() !== "") {
      const { data: existingLocation } = await supabase
        .from("locations")
        .select("id")
        .eq("name", assetData.location.trim())
        .single();

      if (existingLocation) {
        locationId = existingLocation.id;
      } else {
        const { data: newLocation, error: locationError } = await supabase
          .from("locations")
          .insert({ name: assetData.location.trim() })
          .select("id")
          .single();

        if (!locationError) {
          locationId = newLocation.id;
        }
      }
    }

    const { data: existingAssets } = await supabase
      .from("assets")
      .select("id")
      .eq("purchase_id", purchaseId);

    if (existingAssets && existingAssets.length > 0) {
      const { error: assetError } = await supabase
        .from("assets")
        .update({
          description: assetData.description,
          brand: assetData.brand,
          model: assetData.model,
          serial_number: assetData.serial_number,
          equipment_type_id: assetData.equipment_type_id,
          business_unit_id: assetData.business_unit_id,
          location_id: locationId,
          tiempo_garantia: assetData.tiempo_garantia,
          is_transferable: assetData.is_transferable ?? true,
          updated_at: nowUTC(),
        })
        .eq("id", existingAssets[0].id);

      if (assetError) throw assetError;
    }
  }

  async deleteWithRelations(purchaseId: string) {
    const { data: current } = await supabase
      .from("purchases")
      .select("invoice, total_sin_iva")
      .eq("id", purchaseId)
      .single();

    // Delete related assets first
    const { error: assetsError } = await supabase
      .from("assets")
      .delete()
      .eq("purchase_id", purchaseId);

    if (assetsError) {
      console.error("Error deleting purchase assets:", assetsError);
      throw assetsError;
    }

    // Delete related invoice files
    const { error: filesError } = await supabase
      .from("invoice_files")
      .delete()
      .eq("purchase_id", purchaseId);

    if (filesError) {
      console.error("Error deleting purchase invoice files:", filesError);
      throw filesError;
    }

    // Finally delete the purchase
    const { error: purchaseError } = await supabase.from("purchases").delete().eq("id", purchaseId);

    if (purchaseError) throw purchaseError;

    await auditLog.delete(
      "purchases",
      "purchase",
      Number(purchaseId) || null,
      current ? `Factura: ${current.invoice}` : undefined,
    );
  }

  async paginateWithFilters(
    page: number = 1,
    pageSize: number = 20,
    filters?: PurchaseFilters,
  ): Promise<PaginatedResponse<any>> {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let countQuery = supabase.from("purchases").select("*", { count: "exact", head: true });

    let dataQuery = supabase.from("purchases").select(`
        *,
        suppliers(*),
        invoice_files(*),
        assets(
          *,
          business_units(*)
        ),
        facturas(*, factura_estados(*))
      `);

    if (filters) {
      if (filters.supplierId) {
        countQuery = countQuery.eq("supplier_id", filters.supplierId);
        dataQuery = dataQuery.eq("supplier_id", filters.supplierId);
      }
      if (filters.invoice) {
        const pattern = `%${filters.invoice}%`;
        countQuery = countQuery.ilike("invoice", pattern);
        dataQuery = dataQuery.ilike("invoice", pattern);
      }
      if (filters.startDate) {
        countQuery = countQuery.gte("date", filters.startDate);
        dataQuery = dataQuery.gte("date", filters.startDate);
      }
      if (filters.endDate) {
        countQuery = countQuery.lte("date", filters.endDate);
        dataQuery = dataQuery.lte("date", filters.endDate);
      }
    }

    const { count, error: countError } = await countQuery;
    if (countError) throw countError;

    const { data, error } = await dataQuery
      .order("created_at", { ascending: false })
      .range(from, to);

    if (error) throw error;

    return {
      data: data || [],
      totalCount: count || 0,
      currentPage: page,
      pageSize,
      totalPages: Math.ceil((count || 0) / pageSize),
    };
  }
}

export const purchaseRepository = new PurchaseRepository();

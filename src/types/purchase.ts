export interface PurchaseFormData {
  date: string;
  invoice: string;
  supplier_id: string;
  total_sin_iva: number;
}

export interface AssetFormData {
  description: string;
  brand: string;
  model: string;
  serial_number: string;
  equipment_type_id: string;
  business_unit_id: string;
  location: string;
  tiempo_garantia: string;
  is_transferable?: boolean;
}

export interface FileInfo {
  id: string;
  file_path: string;
  file_name: string;
  file_type: string;
  file_size: number;
  uploaded_at: string;
  storage_backend?: "supabase" | "cloudinary" | null;
  external_url?: string | null;
}

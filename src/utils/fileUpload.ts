import { supabase } from "@/integrations/supabase/client";
import { v4 as uuidv4 } from "uuid";

export type UploadedFile = {
  path: string;
  name: string;
  size: number;
  type: string;
  storage_backend?: "supabase" | "cloudinary";
  external_url?: string | null;
};

// Referencia mínima para resolver ver/borrar según backend
export type StoredFileRef = {
  file_path: string;
  storage_backend?: "supabase" | "cloudinary" | null;
  external_url?: string | null;
};

const CLD_ENABLED =
  typeof import.meta !== "undefined" &&
  (import.meta as any).env?.VITE_CLOUDINARY_ENABLED === "true";
const CLD_CLOUD = (import.meta as any).env?.VITE_CLOUDINARY_CLOUD_NAME || "";

const INVOICE_ALLOWED_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
];
const INVOICE_MAX_BYTES = 10 * 1024 * 1024;

/**
 * Uploads a file directly to Supabase Storage with enhanced error handling
 */
export const uploadFile = async (
  bucketName: string,
  file: File,
  folderPath: string = "",
): Promise<UploadedFile | null> => {
  if (bucketName === "invoices") {
    if (!INVOICE_ALLOWED_TYPES.includes(file.type)) {
      throw new Error("Tipo de archivo no permitido para facturas");
    }
    if (file.size > INVOICE_MAX_BYTES) {
      throw new Error("El archivo de factura debe ser menor a 10MB");
    }
    // Subida firmada a Cloudinary (el plan Free no permite presets unsigned).
    // La firma la genera la Edge Function get-cloudinary-signature;
    // el api_secret nunca sale del servidor.
    if (CLD_ENABLED && CLD_CLOUD) {
      return await uploadInvoiceToCloudinary(file, folderPath);
    }
  }

  const fileExt = file.name.split(".").pop();
  const fileName = `${uuidv4()}.${fileExt}`;
  const filePath = folderPath ? `${folderPath}/${fileName}` : fileName;

  const { data, error } = await supabase.storage.from(bucketName).upload(filePath, file, {
    cacheControl: "3600",
    upsert: false,
  });

  if (error) {
    throw new Error(`Error subiendo archivo: ${error.message}`);
  }

  return {
    path: data.path,
    name: file.name,
    size: file.size,
    type: file.type,
    storage_backend: "supabase",
    external_url: null,
  };
};

/**
 * Subida firmada de facturas a Cloudinary (carpeta itsm-invoices/).
 * Documentos fiscales: se sirven originales, sin transformaciones.
 */
const uploadInvoiceToCloudinary = async (
  file: File,
  folderPath: string = "",
): Promise<UploadedFile> => {
  const folder = folderPath ? `itsm-invoices/${folderPath}` : "itsm-invoices";

  // 1) Pedir firma server-side (usuario autenticado, carpeta en allowlist).
  // El firmador devuelve public_id con el nombre real del archivo.
  const { data: sig, error: sigError } = await supabase.functions.invoke(
    "get-cloudinary-signature",
    { body: { folder, filename: file.name } },
  );
  if (sigError || !sig?.signature) {
    throw new Error("No se pudo autorizar la subida a Cloudinary");
  }

  // 2) Subida directa browser -> Cloudinary con la firma.
  // Enviar EXACTAMENTE los params firmados (más file y api_key).
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.apiKey);
  form.append("timestamp", String(sig.timestamp));
  form.append("signature", sig.signature);
  form.append("access_mode", sig.access_mode);
  form.append("type", sig.type);
  form.append("public_id", sig.public_id);

  const response = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/auto/upload`, {
    method: "POST",
    body: form,
  });
  if (!response.ok) {
    throw new Error(`Error subiendo archivo a Cloudinary: ${response.status}`);
  }
  const data = await response.json();
  return {
    path: data.public_id,
    name: file.name,
    size: data.bytes ?? file.size,
    type: file.type,
    storage_backend: "cloudinary",
    external_url: data.secure_url,
  };
};

/**
 * Saves invoice file metadata to the database using RPC function to bypass RLS
 */
export const saveInvoiceFileMetadata = async (purchaseId: string, file: UploadedFile) => {
  // Nota: p_storage_backend/p_external_url existen en la BD (migración cloudinary_backend).
  // El cast se retira al regenerar src/types/database.ts con `supabase gen types`.
  const rpcArgs = {
    p_purchase_id: purchaseId,
    p_file_path: file.path,
    p_file_name: file.name,
    p_file_type: file.type,
    p_file_size: file.size,
    p_storage_backend: file.storage_backend || "supabase",
    p_external_url: file.external_url || null,
  };
  const { data, error } = await supabase.rpc("insert_invoice_file_metadata", rpcArgs as never);

  if (error) {
    throw new Error(`Error guardando metadatos del archivo: ${error.message}`);
  }

  return Array.isArray(data) && data.length > 0 ? data[0] : data;
};

/**
 * Gets the URL for a file in Supabase Storage
 */
export const getFileUrl = (bucketName: string, filePath: string): string => {
  const { data } = supabase.storage.from(bucketName).getPublicUrl(filePath);
  return data.publicUrl;
};

/**
 * URL de lectura de factura según backend (Cloudinary u original Supabase)
 */
export const getInvoiceFileUrl = (file: StoredFileRef): string => {
  if (file.storage_backend === "cloudinary" && file.external_url) {
    return file.external_url;
  }
  return getFileUrl("invoices", file.file_path);
};

/**
 * Fetches invoice files for a purchase
 */
export const fetchInvoiceFiles = async (purchaseId: string) => {
  try {
    const { data, error } = await supabase
      .from("invoice_files")
      .select("*")
      .eq("purchase_id", purchaseId);

    if (error) {
      console.error("Error fetching invoice files:", error);
      throw error;
    }

    return data || [];
  } catch (error) {
    console.error("Error fetching invoice files:", error);
    return [];
  }
};

/**
 * Deletes a file from storage (Cloudinary o Supabase según backend) and its metadata
 */
export const deleteInvoiceFile = async (
  fileId?: string,
  filePath?: string,
  file?: StoredFileRef,
) => {
  try {
    // Borrado en Cloudinary vía Edge Function (destroy requiere api_secret server-side).
    // file_path guarda el public_id en filas cloudinary.
    if (file?.storage_backend === "cloudinary") {
      const { error: fnError } = await supabase.functions.invoke("delete-cloudinary-asset", {
        body: { public_id: file.file_path, resource_type: "auto" },
      });
      if (fnError) {
        console.error("Error deleting file from Cloudinary:", fnError);
        throw fnError;
      }
    }

    // Delete metadata from database
    if (fileId) {
      const { error: metadataError } = await supabase
        .from("invoice_files")
        .delete()
        .eq("id", fileId);

      if (metadataError) {
        console.error("Error deleting file metadata:", metadataError);
        throw metadataError;
      }
    }

    // Delete file from Supabase storage (solo backend supabase)
    if (filePath && file?.storage_backend !== "cloudinary") {
      const { error: storageError } = await supabase.storage.from("invoices").remove([filePath]);

      if (storageError) {
        console.error("Error deleting file from storage:", storageError);
        throw storageError;
      }
    }

    return true;
  } catch (error) {
    console.error("Error deleting file:", error);
    throw error;
  }
};

/**
 * Upload avatar file with proper error handling
 */
export const uploadAvatar = async (file: File, userId: string): Promise<string> => {
  const uploadedFile = await uploadFile("avatars", file, userId);

  if (!uploadedFile) {
    throw new Error("No se pudo subir el archivo de avatar");
  }

  const publicUrl = getFileUrl("avatars", uploadedFile.path);

  return publicUrl;
};

/**
 * Delete avatar file from storage
 */
export const deleteAvatar = async (avatarUrl: string): Promise<void> => {
  if (!avatarUrl.includes("/avatars/")) {
    return;
  }

  const filePath = avatarUrl.split("/avatars/")[1];
  if (!filePath) {
    return;
  }

  const { error } = await supabase.storage.from("avatars").remove([filePath]);

  if (error) {
    throw error;
  }
};

import { supabase } from "@/integrations/supabase/client";
import { TicketAttachment } from "@/types/helpdesk";
import { ticketHistoryService } from "./ticketHistoryService";

export const ticketAttachmentService = {
  async fetchTicketAttachments(ticketId: string) {
    const { data, error } = await supabase
      .from("ticket_attachments" as any)
      .select("*")
      .eq("ticket_id", ticketId)
      .order("uploaded_at", { ascending: false });

    if (error) throw error;
    return data as any as TicketAttachment[];
  },

  // Límite para adjuntos manuales de tickets (igual que facturas)
  // Tipos: imágenes, pdf, office, texto y zip
  async addAttachment(ticketId: string, file: File) {
    const MAX_BYTES = 20 * 1024 * 1024;
    const ALLOWED_TYPES = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/gif",
      "image/webp",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "text/plain",
      "text/csv",
      "application/zip",
      "application/x-zip-compressed",
    ];
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error("Tipo de archivo no permitido");
    }
    if (file.size > MAX_BYTES) {
      throw new Error("El archivo debe ser menor a 20MB");
    }

    const CLD_ENABLED =
      typeof import.meta !== "undefined" &&
      (import.meta as any).env?.VITE_CLOUDINARY_ENABLED === "true";
    const CLD_CLOUD = (import.meta as any).env?.VITE_CLOUDINARY_CLOUD_NAME || "";
    if (CLD_ENABLED && CLD_CLOUD) {
      return await this.addAttachmentCloudinary(ticketId, file);
    }

    const sanitizedName = file.name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileName = `${Date.now()}-${sanitizedName}`;
    const filePath = `tickets/${ticketId}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("ticket-attachments")
      .upload(filePath, file);

    if (uploadError) throw uploadError;

    const { data, error } = await supabase
      .from("ticket_attachments" as any)
      .insert({
        ticket_id: ticketId,
        file_path: filePath,
        file_name: file.name,
        file_type: file.type,
        file_size: file.size,
        storage_backend: "supabase",
        external_url: null,
      })
      .select()
      .single();

    if (error) throw error;

    await ticketHistoryService.log({
      ticketId,
      accion: "adjunto",
      detalle: `Adjunto: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`,
      metadata: { canal: "web", file_name: file.name, file_size: file.size, backend: "supabase" },
    });

    return data as any as TicketAttachment;
  },

  // Subida firmada de adjuntos manuales a Cloudinary (itsm-images/tickets/<id>)
  async addAttachmentCloudinary(ticketId: string, file: File) {
    const folder = `itsm-images/tickets/${ticketId}`;
    const { data: sig, error: sigError } = await supabase.functions.invoke(
      "get-cloudinary-signature",
      { body: { folder, filename: file.name } },
    );
    if (sigError || !sig?.signature || !sig?.public_id) {
      throw new Error("No se pudo autorizar la subida a Cloudinary");
    }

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

    const { data: row, error } = await supabase
      .from("ticket_attachments" as any)
      .insert({
        ticket_id: ticketId,
        file_path: data.public_id,
        file_name: file.name,
        file_type: file.type,
        file_size: data.bytes ?? file.size,
        storage_backend: "cloudinary",
        external_url: data.secure_url,
      })
      .select()
      .single();

    if (error) throw error;

    await ticketHistoryService.log({
      ticketId,
      accion: "adjunto",
      detalle: `Adjunto: ${file.name} (${((data.bytes ?? file.size) / 1024).toFixed(1)} KB)`,
      metadata: {
        canal: "web",
        file_name: file.name,
        file_size: data.bytes ?? file.size,
        backend: "cloudinary",
      },
    });

    return row as any as TicketAttachment;
  },

  async getDownloadUrl(filePath: string): Promise<string> {
    const { data, error } = await supabase.storage
      .from("ticket-attachments")
      .createSignedUrl(filePath, 3600); // 1 hour expiry

    if (error) throw error;
    return data.signedUrl;
  },

  // URL firmada temporal (1 hora) según backend. El bucket de Storage es
  // privado desde el portal: solo holder con sesión del ticket puede firmar.
  async resolveAttachmentUrl(attachment: TicketAttachment): Promise<string> {
    if (attachment.storage_backend === "cloudinary" && attachment.external_url) {
      return attachment.external_url;
    }
    try {
      return await this.getDownloadUrl(attachment.file_path);
    } catch {
      // Si la firma falla (permisos/formato), devolver URL pública como fallback
      return supabase.storage.from("ticket-attachments").getPublicUrl(attachment.file_path).data
        .publicUrl;
    }
  },

  // Descarga como blob (URL firmada o Cloudinary)
  async downloadAttachment(attachment: TicketAttachment): Promise<void> {
    const url = await this.resolveAttachmentUrl(attachment);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = attachment.file_name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(objectUrl);
  },
};

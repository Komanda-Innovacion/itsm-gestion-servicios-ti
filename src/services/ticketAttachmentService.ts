import { supabase } from "@/integrations/supabase/client";
import { TicketAttachment } from "@/types/helpdesk";
import { validateAttachmentFile } from "./attachmentPolicy";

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

  // Adjuntos manuales de tickets: la carga pasa por la Edge Function
  // `upload-ticket-attachment` (única vía de escritura permitida). La
  // política de adjuntos se valida en el cliente (defensa en profundidad)
  // y de nuevo en el servidor.
  async addAttachment(ticketId: string, file: File) {
    const CLD_ENABLED =
      typeof import.meta !== "undefined" &&
      (import.meta as any).env?.VITE_CLOUDINARY_ENABLED === "true";
    const CLD_CLOUD = (import.meta as any).env?.VITE_CLOUDINARY_CLOUD_NAME || "";
    if (CLD_ENABLED && CLD_CLOUD) {
      return await this.addAttachmentCloudinary(ticketId, file);
    }
    return await this.invocarCargaAdjunto(ticketId, file, "supabase");
  },

  // Subida a Cloudinary: también pasa por la Edge Function
  // `upload-ticket-attachment` con backend "cloudinary"; el navegador ya
  // no sube al CDN de Cloudinary directamente.
  async addAttachmentCloudinary(ticketId: string, file: File) {
    return await this.invocarCargaAdjunto(ticketId, file, "cloudinary");
  },

  // Invoca la Edge Function de subida. El FormData contiene exactamente
  // ticket_id, backend y file (incluye nombre de archivo para validación
  // del lado servidor). La ruta del objeto la construye el servidor.
  async invocarCargaAdjunto(
    ticketId: string,
    file: File,
    backend: "supabase" | "cloudinary",
  ): Promise<TicketAttachment> {
    // Defensa en profundidad: valida el adjunto con la política compartida
    // antes de enviar nada al servidor.
    const validation = await validateAttachmentFile(file);
    if (!validation.ok) {
      throw new Error(validation.message ?? "Archivo no válido");
    }

    const form = new FormData();
    form.append("ticket_id", ticketId);
    form.append("backend", backend);
    // Incluye el nombre de archivo para validación de firma del contenido
    // y para evitar rutas calculadas por el cliente.
    form.append("file", file, file.name);

    const { data, error } = await supabase.functions.invoke("upload-ticket-attachment", {
      body: form,
    });

    if (error) {
      // mensaje del servidor para el usuario
      const mensajeDelServidor = (error as any)?.message ?? "No se pudo subir el adjunto";
      // registrar contexto del error (opcional: context.json() para logs)
      // throw new Error(mensajeDelServidor);
      throw new Error(mensajeDelServidor);
    }

    const respuesta = data as {
      attachment?: TicketAttachment | null;
      error?: string;
    } | null;
    if (!respuesta || !respuesta.attachment) {
      throw new Error(respuesta?.error ?? "No se pudo subir el adjunto");
    }
    return respuesta.attachment;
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
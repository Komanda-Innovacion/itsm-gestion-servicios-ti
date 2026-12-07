import { supabase } from "@/integrations/supabase/client";
import { knowledgeService } from "./knowledgeService";
import type { KnowledgeDocument } from "@/types/ai-assistant";

export const documentService = {
  async uploadAndIndex(
    file: File,
    metadata: {
      titulo: string;
      descripcion?: string;
      categoria_id?: string;
      tipo?: string;
      etiquetas?: string[];
    },
    onProgress?: (msg: string) => void,
  ): Promise<KnowledgeDocument> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Usuario no autenticado");

    const fileExt = file.name.split(".").pop()?.toLowerCase();
    const filePath = `knowledge/${user.id}/${Date.now()}_${file.name}`;

    onProgress?.("Subiendo archivo a almacenamiento...");
    const { error: uploadError } = await supabase.storage
      .from("knowledge_files")
      .upload(filePath, file);

    if (uploadError) throw new Error(`Error al subir archivo: ${uploadError.message}`);

    const {
      data: { publicUrl },
    } = supabase.storage.from("knowledge_files").getPublicUrl(filePath);

    let contenidoTexto = "";

    try {
      if (fileExt === "txt" || fileExt === "md") {
        contenidoTexto = await file.text();
      } else if (fileExt === "pdf") {
        contenidoTexto = await this.extractPDFText(file, onProgress);
      } else if (fileExt === "docx") {
        contenidoTexto = await this.extractDocxText(file, onProgress);
      } else {
        contenidoTexto = `[Documento: ${file.name}] Formato no soportado para extracción automática de texto.`;
      }
    } catch {
      contenidoTexto = `[Documento: ${file.name}] No se pudo extraer el texto automáticamente.`;
    }

    onProgress?.("Guardando documento e indexando...");
    const doc = await knowledgeService.createDocument({
      titulo: metadata.titulo,
      descripcion: metadata.descripcion,
      categoria_id: metadata.categoria_id,
      tipo: metadata.tipo || "documento",
      etiquetas: metadata.etiquetas || [],
      archivo_url: publicUrl,
      archivo_nombre: file.name,
      archivo_tipo: file.type,
      archivo_tamano: file.size,
      contenido_texto: contenidoTexto,
      estado: "activo",
    });

    await knowledgeService.indexDocument(doc.id);

    return doc;
  },

  async ocrImage(
    imageBlob: Blob,
    index: number,
    total: number,
    onProgress?: (msg: string) => void,
  ): Promise<string> {
    onProgress?.(`Extrayendo texto de imagen ${index}/${total}...`);
    const Tesseract = await import("tesseract.js");
    const { data } = await Tesseract.recognize(imageBlob, "spa", {
      logger: (m) => {
        if (m.status === "recognizing text" && onProgress) {
          const pct = Math.round((m.progress || 0) * 100);
          onProgress?.(`Extrayendo texto de imagen ${index}/${total} (${pct}%)...`);
        }
      },
    });
    return data.text.trim();
  },

  async extractDocxText(file: File, onProgress?: (msg: string) => void): Promise<string> {
    onProgress?.("Extrayendo texto del documento Word...");
    const arrayBuffer = await file.arrayBuffer();

    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer });
    const textParts: string[] = [];
    if (result.value?.trim()) textParts.push(result.value.trim());

    onProgress?.("Buscando imágenes en el documento...");
    const JSZip = await import("jszip");
    const zip = await JSZip.loadAsync(arrayBuffer);
    const imageEntries: { name: string; blob: Blob }[] = [];

    for (const [name, entry] of Object.entries(zip.files)) {
      if (!entry.dir && name.startsWith("word/media/")) {
        const blob = await entry.async("blob");
        imageEntries.push({ name, blob });
      }
    }

    if (imageEntries.length === 0) {
      return textParts.join("\n\n") || `[DOCX: ${file.name} - Sin texto extraíble]`;
    }

    onProgress?.(`${imageEntries.length} imagen(es) encontrada(s). Extrayendo texto...`);

    for (let i = 0; i < imageEntries.length; i++) {
      try {
        const imageText = await this.ocrImage(
          imageEntries[i].blob,
          i + 1,
          imageEntries.length,
          onProgress,
        );
        if (imageText) {
          textParts.push(`[Imagen ${i + 1}: ${imageText}]`);
        }
      } catch {
        console.error(`OCR failed for ${imageEntries[i].name}`);
      }
    }

    return textParts.join("\n\n") || `[DOCX: ${file.name} - Sin texto extraíble]`;
  },

  async extractPDFText(file: File, onProgress?: (msg: string) => void): Promise<string> {
    onProgress?.("Extrayendo texto del PDF...");
    const arrayBuffer = await file.arrayBuffer();

    const pdfjsLib = await import("pdfjs-dist");
    const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;

    let fullText = "";
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item: any) => item.str).join(" ");
      fullText += pageText + "\n";
    }
    fullText = fullText.trim();

    if (fullText.length >= 100) {
      return fullText;
    }

    onProgress?.("Texto extraído muy corto, aplicando OCR a las páginas...");
    const ocrParts: string[] = [];
    if (fullText) ocrParts.push(fullText);

    for (let i = 1; i <= pdf.numPages; i++) {
      try {
        onProgress?.(`Renderizando página ${i}/${pdf.numPages} para OCR...`);
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d")!;
        await page.render({ canvasContext: ctx, viewport }).promise;

        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, "image/png"),
        );
        if (!blob) continue;

        const pageText = await this.ocrImage(blob, i, pdf.numPages, onProgress);
        if (pageText) {
          ocrParts.push(`[Página ${i}: ${pageText}]`);
        }
      } catch (e) {
        console.error(`OCR failed for page ${i}:`, e);
      }
    }

    return ocrParts.join("\n\n") || `[PDF: ${file.name} - No se pudo extraer texto]`;
  },

  async deleteDocument(id: string): Promise<void> {
    const doc = await knowledgeService.fetchDocumentById(id);

    if (doc.archivo_url) {
      const filePath = doc.archivo_url.split("/knowledge_files/")[1];
      if (filePath) {
        await supabase.storage.from("knowledge_files").remove([filePath]);
      }
    }

    await knowledgeService.deleteDocument(id);
  },
};

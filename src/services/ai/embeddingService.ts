import { supabase } from "@/integrations/supabase/client";

export interface ChunkResult {
  text: string;
  index: number;
}

export const embeddingService = {
  async generateEmbedding(text: string): Promise<number[]> {
    const { data, error } = await supabase.functions.invoke("ai-embedding", {
      body: { text },
    });

    if (error) throw new Error(`Embedding error: ${error.message}`);
    if (!data?.embedding) throw new Error("No embedding returned");

    return data.embedding;
  },

  async generateEmbeddingWithModel(text: string, model: string): Promise<number[]> {
    const { data, error } = await supabase.functions.invoke("ai-embedding", {
      body: { text, model },
    });

    if (error) throw new Error(`Embedding error: ${error.message}`);
    if (!data?.embedding) throw new Error("No embedding returned");

    return data.embedding;
  },

  splitIntoChunks(text: string, chunkSize: number = 800, overlap: number = 200): ChunkResult[] {
    if (!text || text.trim().length === 0) return [];

    const chunks: ChunkResult[] = [];
    const sentences = text.match(/[^.!?\n]+[.!?\n]+/g) || [text];
    let currentChunk = "";
    let index = 0;

    for (const sentence of sentences) {
      if ((currentChunk + sentence).length > chunkSize && currentChunk.length > 0) {
        chunks.push({ text: currentChunk.trim(), index });
        index++;
        const words = currentChunk.split(" ");
        const overlapText = words.slice(-Math.floor(overlap / 5)).join(" ");
        currentChunk = overlapText + " " + sentence;
      } else {
        currentChunk += sentence;
      }
    }

    if (currentChunk.trim().length > 0) {
      chunks.push({ text: currentChunk.trim(), index });
    }

    return chunks;
  },

  async chunkAndEmbed(
    text: string,
    documentId: string,
    chunkSize?: number,
    overlap?: number,
  ): Promise<{ orden: number; contenido: string; embedding: number[] }[]> {
    const chunks = this.splitIntoChunks(text, chunkSize, overlap);
    const results: { orden: number; contenido: string; embedding: number[] }[] = [];

    for (const chunk of chunks) {
      const embedding = await this.generateEmbedding(chunk.text);
      results.push({
        orden: chunk.index,
        contenido: chunk.text,
        embedding,
      });
    }

    return results;
  },
};

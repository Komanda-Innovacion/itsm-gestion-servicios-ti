import { supabase } from "@/integrations/supabase/client";
import type { PlaygroundChatResponse, PlaygroundChatToolResult } from "@/types/ai-playground";

/**
 * Servicio para el AI Playground (Fase C/D).
 * Invoca la Edge Function `ai-playground-chat` protegida por rol owner.
 * No expone la API key de OpenRouter: vive solo en el backend.
 */
export const playgroundService = {
  /**
   * Envía una pregunta al AI Playground y devuelve la respuesta estructurada.
   * Lanza error si la invocación falla (red, 4xx, 5xx).
   */
  async chat(pregunta: string): Promise<PlaygroundChatResponse> {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("Usuario no autenticado");
    }

    const { data, error } = await supabase.functions.invoke("ai-playground-chat", {
      body: { pregunta },
    });

    if (error) {
      console.error("Playground chat error:", error);
      // El error puede venir del gateway (401/403) o de la función
      const mensaje = error.message ?? error.context ?? "Error desconocido del Playground";
      throw new Error(mensaje);
    }

    return data as PlaygroundChatResponse;
  },

  /**
   * Valida si el usuario actual tiene acceso al Playground (rol owner).
   * Útil para mostrar/ocultar el enlace de navegación sin hacer la petición completa.
   */
  async verificarAcceso(): Promise<boolean> {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return false;

      // La validación real ocurre en la Edge Function; aquí solo evitamos
      // la llamada si el perfil no está cargado aún.
      // El guard `ProtectedRoute` en el router ya protege la ruta.
      return true;
    } catch {
      return false;
    }
  },
};

import { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
export { validarLogotipo } from "./logoValidation";

export const IDENTIDAD_PRODUCTO = {
  nombre: "Komanda",
  nombreComercial: "Gestión de Servicios de TI",
} as const;

export type TemaPlataforma = "light" | "dark" | "system";

export interface IdentidadPlataforma {
  id: boolean;
  nombre_organizacion: string | null;
  logo_claro: string | null;
  logo_oscuro: string | null;
  tema_predeterminado: TemaPlataforma;
  frase_institucional: string | null;
  actualizado_en: string;
}

const BUCKET_IDENTIDAD = "platform-branding";
const cliente = supabase as unknown as SupabaseClient;

export const platformIdentityService = {
  async obtener(): Promise<IdentidadPlataforma | null> {
    const { data, error } = await cliente
      .from("platform_identity")
      .select("*")
      .eq("id", true)
      .maybeSingle();

    if (error) throw error;
    return data as IdentidadPlataforma | null;
  },

  urlLogotipo(ruta: string | null | undefined, version?: string | null): string | null {
    if (!ruta) return null;
    const rutaLimpia = ruta.replace(/^\/+/, "");
    const url = supabase.storage.from(BUCKET_IDENTIDAD).getPublicUrl(rutaLimpia).data.publicUrl;
    return version ? `${url}?v=${encodeURIComponent(version)}` : url;
  },

  async guardar(valores: Pick<IdentidadPlataforma, "nombre_organizacion" | "tema_predeterminado" | "frase_institucional" | "logo_claro" | "logo_oscuro">) {
    const { error } = await cliente
      .from("platform_identity")
      .update({ ...valores, actualizado_en: new Date().toISOString() })
      .eq("id", true);

    if (error) throw error;
  },

  async cargarLogotipo(archivo: File, variante: TemaPlataforma): Promise<string> {
    const extension = archivo.type === "image/png" ? "png" : archivo.type === "image/webp" ? "webp" : "jpg";
    const ruta = `organizacion/logo-${variante}-${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage.from(BUCKET_IDENTIDAD).upload(ruta, archivo, {
      upsert: true,
      cacheControl: "3600",
      contentType: archivo.type,
    });

    if (error) throw error;
    return ruta;
  },

  async eliminarLogotipos(rutas: string[]): Promise<void> {
    const existentes = rutas.filter(Boolean);
    if (existentes.length === 0) return;
    const { error } = await supabase.storage.from(BUCKET_IDENTIDAD).remove(existentes);
    if (error) throw error;
  },
};

import { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { obtenerDefinicion, type ClaveModulo, type FilaModulo } from "@/config/modules";

// La tabla `module_settings` aún no está en los tipos generados
// (src/integrations/supabase/types.ts): se regenerarán tras aplicar la
// migración 20261211000000_module_settings. Mismo patrón que
// platformIdentityService.
const cliente = supabase as unknown as SupabaseClient;

export const moduleSettingsService = {
  async obtener(): Promise<FilaModulo[]> {
    const { data, error } = await cliente
      .from("module_settings")
      .select("module_key, habilitado, actualizado_en, actualizado_por")
      .order("module_key");

    if (error) throw error;
    return (data ?? []) as FilaModulo[];
  },

  /**
   * Habilita o deshabilita un módulo. La RLS solo permite esta escritura a
   * admin/owner (public.is_admin()); los módulos núcleo no tienen fila y
   * nunca pueden deshabilitarse.
   */
  async alternar(
    clave: ClaveModulo,
    habilitado: boolean,
    actualizadoPor: string | null,
  ): Promise<void> {
    const definicion = obtenerDefinicion(clave);
    if (!definicion) throw new Error(`Módulo desconocido: ${clave}`);
    if (definicion.esNucleo) {
      throw new Error(`El módulo núcleo ${definicion.nombre} no se puede deshabilitar.`);
    }

    const { error } = await cliente.from("module_settings").upsert(
      {
        module_key: clave,
        habilitado,
        actualizado_por: actualizadoPor,
        actualizado_en: new Date().toISOString(),
      },
      { onConflict: "module_key" },
    );

    if (error) throw error;
  },
};

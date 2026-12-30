import { supabase } from "@/integrations/supabase/client";
import type { KnowledgeConfig } from "@/types/ai-assistant";
import type { ProveedorIA } from "@/config/aiProveedores";

/** Estado de una API key guardada, sin exponer su valor completo. */
export interface EstadoClaveProveedor {
  configurada: boolean;
  ultimos4: string | null;
}

export interface EstadoProveedoresIA {
  /** Configuración pública (sin claves) clave → valor. */
  config: Record<string, string>;
  claves: Record<ProveedorIA, EstadoClaveProveedor>;
}

export interface ResultadoPruebaProveedor {
  ok: boolean;
  proveedor: ProveedorIA;
  modelo: string;
  latenciaMs: number | null;
  mensaje: string;
}

const CLAVE_API_KEY = (proveedor: ProveedorIA) => `ia_api_key_${proveedor}`;

export const aiConfigService = {
  async getAll(): Promise<KnowledgeConfig[]> {
    const { data, error } = await supabase.from("knowledge_config").select("*").order("clave");
    if (error) throw error;
    return data as KnowledgeConfig[];
  },

  async getByKey(clave: string): Promise<string | null> {
    const { data, error } = await supabase
      .from("knowledge_config")
      .select("valor")
      .eq("clave", clave)
      .single();
    if (error) return null;
    return (data as any)?.valor || null;
  },

  async update(clave: string, valor: string): Promise<void> {
    const { error } = await supabase
      .from("knowledge_config")
      .upsert({ clave, valor }, { onConflict: "clave" });
    if (error) throw error;
  },

  async updateBatch(configs: { clave: string; valor: string }[]): Promise<void> {
    const { error } = await supabase
      .from("knowledge_config")
      .upsert(configs, { onConflict: "clave" });
    if (error) throw error;
  },

  /**
   * Configuración de proveedores IA en lectura segura: la RPC
   * `obtener_config_proveedores_ia` devuelve todo menos las claves,
   * de las que solo reporta si están guardadas y sus últimos 4
   * caracteres. Si la migración aún no se aplicó en el entorno, se
   * cae a la lectura directa filtrando los secretos en el cliente
   * (el valor completo nunca queda en el estado de la UI).
   */
  async obtenerEstadoProveedoresIA(): Promise<EstadoProveedoresIA> {
    const rpc = supabase.rpc.bind(supabase) as unknown as (
      nombre: string,
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
    const { data, error } = await rpc("obtener_config_proveedores_ia");

    if (!error && data && typeof data === "object") {
      const crudo = data as {
        config?: Record<string, string>;
        claves?: Partial<Record<ProveedorIA, EstadoClaveProveedor>>;
      };
      if (crudo.config && crudo.claves) {
        const sinClaves: Record<ProveedorIA, EstadoClaveProveedor> = {
          openai: crudo.claves.openai ?? { configurada: false, ultimos4: null },
          anthropic: crudo.claves.anthropic ?? { configurada: false, ultimos4: null },
          openrouter: crudo.claves.openrouter ?? { configurada: false, ultimos4: null },
        };
        return { config: crudo.config, claves: sinClaves };
      }
    }

    const filas = await this.getAll();
    const config: Record<string, string> = {};
    const claves = {} as Record<ProveedorIA, EstadoClaveProveedor>;
    for (const proveedor of ["openai", "anthropic", "openrouter"] as ProveedorIA[]) {
      claves[proveedor] = { configurada: false, ultimos4: null };
    }
    for (const fila of filas) {
      if (fila.clave.startsWith("ia_api_key_") || fila.tipo === "secreto") {
        const proveedor = fila.clave.replace("ia_api_key_", "") as ProveedorIA;
        if (proveedor in claves) {
          const valor = fila.valor.trim();
          claves[proveedor] = {
            configurada: valor.length > 0,
            ultimos4: valor.length >= 4 ? valor.slice(-4) : null,
          };
        }
        continue;
      }
      config[fila.clave] = fila.valor;
    }
    return { config, claves };
  },

  /**
   * Activa/desactiva explícitamente el procesamiento de experiencia y
   * programa/desprograma su cron en el backend (solo admin/owner).
   */
  async configurarProcesamientoExperiencia(habilitado: boolean): Promise<{
    habilitado: boolean;
    cron_programado: boolean;
    motivo?: string | null;
    trabajos_pendientes?: number;
  }> {
    const { data, error } = await supabase.rpc(
      "configurar_procesamiento_experiencia" as never,
      { p_habilitado: habilitado } as never,
    );
    if (error) throw error;
    return (data ?? { habilitado, cron_programado: false }) as {
      habilitado: boolean;
      cron_programado: boolean;
      motivo?: string | null;
      trabajos_pendientes?: number;
    };
  },

  /** Quita la clave guardada de un proveedor (vuelve a la del servidor). */
  async quitarClaveProveedor(proveedor: ProveedorIA): Promise<void> {
    await this.update(CLAVE_API_KEY(proveedor), "");
  },

  /**
   * Prueba una conexión contra el proveedor sin guardar nada: usa la
   * clave tecleada si se pasa, o la guardada/en el servidor si no.
   */
  async probarProveedorIA(args: {
    proveedor: ProveedorIA;
    modelo?: string;
    apiKey?: string;
    baseUrl?: string;
  }): Promise<ResultadoPruebaProveedor> {
    const { data, error } = await supabase.functions.invoke("ai-provider-test", {
      body: {
        proveedor: args.proveedor,
        ...(args.modelo?.trim() ? { modelo: args.modelo.trim() } : {}),
        ...(args.apiKey?.trim() ? { apiKey: args.apiKey.trim() } : {}),
        ...(args.baseUrl?.trim() ? { baseUrl: args.baseUrl.trim() } : {}),
      },
    });

    if (error) {
      // FunctionsHttpError: el cuerpo JSON de la función trae el detalle.
      let mensaje = error.message ?? "No se pudo contactar el servidor de prueba";
      try {
        const contexto = (error as { context?: { clone?: () => { json: () => Promise<unknown> } } })
          .context;
        const cuerpo = (await contexto?.clone?.().json()) as { error?: string } | undefined;
        if (cuerpo?.error) mensaje = cuerpo.error;
      } catch (_e) {
        /* se conserva el mensaje de transporte */
      }
      return {
        ok: false,
        proveedor: args.proveedor,
        modelo: args.modelo?.trim() ?? "",
        latenciaMs: null,
        mensaje,
      };
    }

    const r = (data ?? {}) as {
      ok?: boolean;
      proveedor?: ProveedorIA;
      modelo?: string;
      latencia_ms?: number;
      muestra?: string;
      error?: string;
    };
    return {
      ok: r.ok === true,
      proveedor: r.proveedor ?? args.proveedor,
      modelo: r.modelo ?? args.modelo?.trim() ?? "",
      latenciaMs: typeof r.latencia_ms === "number" ? r.latencia_ms : null,
      mensaje: r.ok ? (r.muestra ? `Respondió: ${r.muestra}` : "Conexión correcta") : (r.error ?? "Sin detalle del proveedor"),
    };
  },
};

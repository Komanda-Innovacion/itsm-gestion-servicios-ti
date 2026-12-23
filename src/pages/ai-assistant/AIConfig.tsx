import { AiProvidersSettings } from "@/components/settings/AiProvidersSettings";

/**
 * Configuración IA — misma pantalla que Configuración → Proveedores IA.
 * Se conserva la ruta `/ai-assistant/config` (acceso desde el menú del
 * asistente) reutilizando el único componente de configuración, para que
 * proveedor, modelo y API keys solo se administren en un lugar.
 */
export default function AIConfig() {
  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <AiProvidersSettings />
    </div>
  );
}

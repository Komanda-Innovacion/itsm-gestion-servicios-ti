/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL base del proyecto Supabase. */
  readonly VITE_SUPABASE_URL?: string;
  /** Clave pública (anon/publishable) de Supabase. Nunca uses la service_role aquí. */
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Correos con permisos de administrador (separados por coma). */
  readonly VITE_ADMIN_EMAILS?: string;
  /** Habilita la subida de archivos a Cloudinary. */
  readonly VITE_CLOUDINARY_ENABLED?: string;
  /** Nombre del cloud de Cloudinary. */
  readonly VITE_CLOUDINARY_CLOUD_NAME?: string;
  /** Token del widget de Userback (feedback). Opcional. */
  readonly VITE_USERBACK_TOKEN?: string;
  /** Activa o desactiva la instrumentación de OpenTelemetry en el navegador. */
  readonly VITE_OTEL_ENABLED?: string;
  /** Umbral en milisegundos a partir del cual una petición se considera lenta. */
  readonly VITE_OTEL_SLOW_THRESHOLD_MS?: string;
  /** Nombre del servicio reportado en las trazas. */
  readonly VITE_OTEL_SERVICE_NAME?: string;
  /** Ratio de muestreo (0 a 1) aplicado a las trazas exportadas. */
  readonly VITE_OTEL_SAMPLING_RATIO?: string;
  /** Endpoint base OTLP/HTTP (Jaeger, Tempo o Collector). Opcional. */
  readonly VITE_OTEL_EXPORTER_OTLP_ENDPOINT?: string;
  /** Desactiva la persistencia de las peticiones lentas en Supabase. */
  readonly VITE_OTEL_PERSIST?: string;
  /** Versión de la aplicación, expuesta para el recurso de las trazas. */
  readonly VITE_APP_VERSION?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

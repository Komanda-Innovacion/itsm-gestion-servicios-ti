# Monitoreo de peticiones lentas con OpenTelemetry

Instrumentación de extremo a extremo para detectar y analizar las peticiones
que superan el umbral de latencia configurado. El dashboard es **exclusivo del
rol `owner`** (`/monitoreo`).

## 1. Arquitectura

```
Navegador (React + Vite)
  └─ SDK de OpenTelemetry (src/integrations/otel/)
       ├─ Instrumentación automática de `fetch`
       ├─ Procesador de peticiones lentas → tabla `slow_requests`
       └─ Exportador OTLP (opcional, carga diferida)

Edge Functions (Deno)
  └─ _shared/telemetria.ts → mide duración → tabla `slow_requests`

Supabase (PostgreSQL)
  ├─ tabla `slow_requests` (RLS: inserta el propio usuario, lee el owner)
  ├─ RPC `slow_requests_stats` (agregados para el dashboard)
  └─ retención de 30 días dentro de `run_retention_cleanup()`
```

## 2. Archivos

| Archivo                                                | Responsabilidad                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| `src/integrations/otel/config.ts`                      | Lectura de la configuración por variables de entorno               |
| `src/integrations/otel/telemetria.ts`                  | Registro del SDK, instrumentación de `fetch` y exportador OTLP     |
| `src/integrations/otel/init.ts`                        | Punto de entrada (efecto lateral, se importa en `main.tsx`)        |
| `src/integrations/otel/procesadorPeticionesLentas.ts`  | Detecta los spans que superan el umbral y los registra             |
| `src/integrations/otel/operacion.ts`                   | Normaliza la URL a una operación (tabla, RPC o Edge Function)      |
| `src/integrations/otel/storePeticionesLentas.ts`       | Buffer en memoria con los eventos recientes                        |
| `src/integrations/otel/spans.ts`                       | Helper para spans manuales de operaciones de dominio               |
| `src/integrations/otel/procesadorDelegado.ts`          | Processor que permite registrar el exportador OTLP en diferido     |
| `src/services/slowRequestService.ts`                   | Lectura y escritura de la tabla `slow_requests`                    |
| `src/hooks/usePeticionesLentas.ts`                     | Hooks de React Query del dashboard                                 |
| `src/pages/monitoreo/MonitoreoLatencia.tsx`            | Dashboard de latencia (solo `owner`)                               |
| `supabase/functions/_shared/telemetria.ts`             | Telemetría equivalente para las Edge Functions                     |
| `supabase/migrations/20261109000000_slow_requests_telemetria.sql` | Tabla, RLS, RPC de agregados y retención              |

## 3. Variables de entorno

Todas son opcionales; sin ninguna, la telemetría funciona igual (detección y
persistencia local en Supabase), sólo que sin exportación a un collector.

| Variable                          | Por defecto | Descripción                                                             |
| --------------------------------- | ----------- | ----------------------------------------------------------------------- |
| `VITE_OTEL_ENABLED`               | `true`      | Activa o desactiva toda la instrumentación                              |
| `VITE_OTEL_SLOW_THRESHOLD_MS`     | `2000`      | Umbral (ms) a partir del cual una petición se considera lenta          |
| `VITE_OTEL_SERVICE_NAME`          | `itsm-frontend` | Nombre del servicio en el recurso de las trazas                      |
| `VITE_OTEL_SAMPLING_RATIO`        | `1`         | Ratio de muestreo aplicado al exportador OTLP                          |
| `VITE_OTEL_EXPORTER_OTLP_ENDPOINT`| —           | Endpoint base del collector (Jaeger, Tempo, OpenTelemetry Collector)    |
| `VITE_OTEL_PERSIST`               | `true`      | Desactiva la persistencia de los eventos lentos en Supabase             |
| `VITE_APP_VERSION`                | —           | Versión reportada en el recurso de las trazas                           |

Si se define `VITE_OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`, las
trazas se exportan a `http://localhost:4318/v1/traces`.

## 4. Collector OTLP (opcional)

Para tener las trazas completas en un backend (Jaeger, Grafana Tempo u
OpenTelemetry Collector):

```bash
# Jaeger con OTLP HTTP habilitado
docker run -d --name jaeger -p 16686:16686 -p 4318:4318 \
  jaegertracing/all-in-one:1.57
```

Después, en el `.env` del frontend:

```bash
VITE_OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318
```

> **CSP:** si el collector vive en otro origen, hay que añadirlo a la
> directiva `connect-src` de `vercel.json`, que hoy sólo permite el origen de
> Supabase, Vercel, Userback, Cloudinary y OpenRouter.

## 5. Acceso al dashboard

- Ruta: `/monitoreo` (protegida con `requireOwner`; el sidebar sólo muestra el
  enlace a usuarios con rol `owner`).
- Contenido: KPIs (total, promedio, p50, p95, máxima, errores), evolución por
  hora, top de operaciones lentas y detalle de cada evento.
- Refresco automático cada 30 segundos.

## 6. Modelo de datos y permisos

Tabla `public.slow_requests`:

| Columna             | Tipo          | Notas                                              |
| ------------------- | ------------- | -------------------------------------------------- |
| `id`                | `uuid`        | Clave primaria                                     |
| `trace_id`/`span_id`| `text`        | Identificadores de la traza OpenTelemetry           |
| `operation`         | `text`        | `tickets`, `rpc:ticket_stats`, `edge:ai-chat`, ...  |
| `source`            | `text`        | `frontend` o `edge_function`                       |
| `http_method`       | `text`        | Verbo HTTP                                         |
| `http_url`          | `text`        | URL completa (truncada a 500 caracteres)            |
| `http_status_code`  | `integer`     | Código de respuesta                                 |
| `duration_ms`       | `numeric`     | Latencia medida                                    |
| `threshold_ms`      | `integer`     | Umbral aplicado en el momento de la medición        |
| `user_id`           | `uuid`        | Usuario que-la generó (FK a `profiles`)             |
| `route`             | `text`        | Ruta de la app en el navegador                      |
| `attributes`        | `jsonb`       | Atributos del span                                  |
| `created_at`        | `timestamptz` | Fecha de creación                                   |

Políticas RLS:

- **INSERT** (`slow_requests_insert_own`): sólo usuarios autenticados y sólo
  sobre sus propias filas (`auth.uid() = user_id`).
- **SELECT** (`slow_requests_select_owner`): sólo el rol `owner`
  (`public.is_owner_user(auth.uid())`).

La RPC `slow_requests_stats` es `SECURITY INVOKER`: respeta RLS, así que un
usuario sin rol `owner` obtiene ceros en lugar de datos ajenos.

Retención: 30 días, ejecutada por el job semanal `weekly-retention-cleanup`
(`public.run_retention_cleanup()`).

## 7. Edge Functions instrumentadas

- `ai-chat` — umbral 8 000 ms (embeddings + modelo de lenguaje).
- `classify-ticket` — umbral 5 000 ms (clasificación con modelo de lenguaje).

Para añadir telemetría a otra función:

```ts
import { conTelemetriaEdge } from "../_shared/telemetria.ts";

serve(async (req) =>
  conTelemetriaEdge(req, { nombre: "mi-funcion", umbralMs: 3000 }, () => manejar(req)),
);
```

## 8. Limitaciones conocidas

- La instrumentación del navegador sólo observa el tráfico del cliente: las
  consultas que se ejecutan íntegramente en el backend (cron, Edge Functions
  sin calledor) sólo aparecen si la función está instrumentada.
- En respuestas con streaming (por ejemplo `ai-chat`), la latencia medida es el
  tiempo hasta la primera respuesta (TTFB), no la duración total del stream.
- Las políticas CORS del collector deben permitir el origen de la aplicación
  (`Access-Control-Allow-Origin`) para poder exportar trazas.
- El coste en bundle del SDK es de ~15 kB gzip en el chunk principal; el
  exportador OTLP queda en un chunk aparte (13 kB) que sólo se descarga cuando
  hay endpoint configurado.

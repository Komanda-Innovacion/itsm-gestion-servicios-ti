# ITSM - Gestión de Servicios de TI

Sistema integral de gestión de activos tecnológicos, helpdesk y mantenimiento.

## Características

### Gestión de Activos

- Registro y seguimiento de equipos tecnológicos
- Estados: activo, mantenimiento, dado de baja
- Ubicaciones y asignaciones
- Historial de cambios

### Compras y Facturación

- Registro de compras con múltiples estados
- Adjunto de facturas (PDF/imágenes)
- Vinculación con activos
- Estados: pendiente, aprobado, rechazado, recibido

### Helpdesk

- Sistema de tickets con numeración automática (TCK-000001)
- Categorías: Soporte Técnico, Solicitud de Servicio, Incidente, Consulta, Mantenimiento
- Prioridades: baja, media, alta, crítica
- Comentarios internos/externos
- Adjuntos en tickets
- Base de conocimientos
- Noticias y comunicados

### Seguimiento de Toner

- Control de inventario de toners
- Estados: disponible, instalado, vacío
- Registro de instalaciones por área

### Mantenimiento

- Programación de mantenimiento preventivo
- Ejecución de tareas de mantenimiento
- Historial de mantenimiento
- Checklists personalizables

### Comunicación

- Newsletters masivos
- Encuestas de satisfacción
- Notificaciones push

### Estadísticas

- Dashboard con métricas clave
- Análisis de helpdesk
- Reportes de inventario y compras

## Tecnologías

- **Frontend**: React 18 + Vite + TypeScript
- **Estilos**: Tailwind CSS + shadcn/ui
- **Backend**: Supabase (PostgreSQL + Auth + Storage + Edge Functions)
- **Estado**: TanStack React Query
- **Rutas**: React Router v6
- **PWA**: Service Workers con Vite PWA

## Estructura del Proyecto

```
src/
├── components/     # Componentes reutilizables
├── contexts/      # Contextos de React (Auth)
├── hooks/         # Hooks personalizados
├── integrations/ # Configuración de Supabase
├── lib/           # Utilidades
├── pages/         # Páginas de la aplicación
│   ├── helpdesk/  # Módulo de helpdesk
│   └── maintenance/ # Módulo de mantenimiento
├── repositories/  # Patrón Repository
├── schemas/       # Esquemas de validación Zod
├── services/      # Servicios de datos
├── types/         # Tipos TypeScript
└── utils/         # Utilidades
```

## Requisitos

- Node.js 22 o superior (recomendado; el proyecto se desarrolló con Node 26)
- npm
- CLI de Supabase (`npm i -g supabase`) e iniciar sesión con `supabase login`
- Cuenta de Supabase, cuenta de Vercel y un dominio de correo verificado para enviar correos

## 1. Crear el proyecto de Supabase

1. En [supabase.com/dashboard](https://supabase.com/dashboard) crea un proyecto nuevo.
2. Anota el **Project URL** (`https://<ref>.supabase.co`) y el **Project ID** (`<ref>`).
3. En *Project Settings → API* copia la **anon key** (publishable key). Nunca uses la `service_role` en el frontend.
4. En *Authentication → URL Configuration* añade como **Site URL** y **Redirect URLs** la URL de tu despliegue (por ejemplo `https://tu-app.vercel.app`).

## 2. Crear la base de datos

El repositorio conserva las migraciones incrementales en `supabase/migrations/`. Para una instalación nueva, primero genera un bootstrap desde el proyecto Supabase canónico. Esto es necesario porque parte del historial inicial fue creado sobre tablas que ya existían y no representa, por sí solo, una instalación desde cero.

Configura el `project_id` real en `supabase/config.toml`, inicia sesión y ejecuta:

```bash
supabase login
bash scripts/exportar-esquema-inicial.sh
```

El script crea `supabase/bootstrap.sql` con el esquema actual de `public`, `storage` y `extensions`. Revisa ese archivo antes de publicarlo: no debe contener datos de negocio ni claves secretas. Para validar el bootstrap, restáuralo en un proyecto Supabase vacío y comprueba las tablas, políticas RLS, funciones, buckets y extensiones requeridas. Los trabajos de `pg_cron` y los secrets de Edge Functions se configuran aparte.

> `supabase/bootstrap.sql` es el punto de partida para proyectos nuevos. No se debe agregar como una migración con fecha dentro de `supabase/migrations/`, porque se ejecutaría después del historial existente. Las migraciones fechadas continúan siendo el mecanismo para actualizar proyectos ya instalados.

Después de restaurar el bootstrap en un proyecto nuevo, no ejecutes `supabase db push` directamente: la CLI todavía detectará las migraciones históricas como pendientes. Primero valida que el bootstrap sea equivalente al proyecto canónico y reconcilia el historial con `supabase migration repair --status applied --linked <VERSIONES>`, o usa una rama de publicación que contenga únicamente el bootstrap y las migraciones creadas a partir de ese punto.

Con el proyecto vinculado:

```bash
supabase link --project-ref <TU_PROJECT_ID>
supabase db push
```

Para un proyecto nuevo, aplica primero `supabase/bootstrap.sql` desde el SQL Editor o con `psql`. También puedes aplicar las migraciones una por una desde *SQL Editor* del dashboard, en orden cronológico por nombre de archivo, si estás reconstruyendo el historial completo en un entorno controlado.

Las migraciones crean las tablas, políticas RLS, funciones RPC, vistas, buckets de Storage (`avatars`, `ticket-attachments`, `newsletter-images`, `transfer-evidence`, `activity-report-photos`, `quiz-images`) y trabajos programados con `pg_cron`. Revisa `supabase/config.toml` para los parámetros de las Edge Functions.

Para comprobar que las migraciones se aplicaron, revisa la pestaña *Table Editor* del dashboard o ejecuta `supabase db pull` para traer el esquema remoto y compararlo con `supabase/migrations/`. Si una migración falla, el dashboard muestra el error en *Database → Migrations*.

## 3. Configurar los secrets de Supabase

Las Edge Functions leen su configuración de los secrets del proyecto. Configura como mínimo:

```bash
supabase secrets set \
  SUPABASE_URL="https://TU_PROYECTO.supabase.co" \
  SUPABASE_SERVICE_ROLE_KEY="TU_SERVICE_ROLE_KEY" \
  RESEND_API_KEY="re_TU_KEY" \
  FROM_EMAIL="soporte@TU_DOMINIO.com" \
  PUBLIC_SITE_URL="https://TU_APP.vercel.app" \
  APP_URL="https://TU_APP.vercel.app"
```

Opcionales, según qué módulos actives:

```bash
supabase secrets set \
  OPENROUTER_API_KEY="sk-or-TU_KEY" \
  SLACK_WEBHOOK_URL="https://hooks.slack.com/services/TU/WEBHOOK" \
  TELEGRAM_BOT_TOKEN="TU_TOKEN" \
  REGISTER_RUSTDESK_API_KEY="TU_KEY" \
  CLOUDINARY_ENABLED="true" \
  CLOUDINARY_CLOUD_NAME="TU_CLOUD" \
  CLOUDINARY_API_KEY="TU_KEY" \
  CLOUDINARY_API_SECRET="TU_SECRET" \
  VAPID_EMAIL="mailto:sistemas@TU_DOMINIO.com" \
  VAPID_PRIVATE_KEY_B64="TU_CLAVE_B64"
```

Lista completa y descripción en `.env.example`. Consulta los secrets cargados con `supabase secrets list`.

> **Resend:** para enviar correos desde tu propio dominio, verifícalo en *Resend → Domains* y usa un remitente como `soporte@TU_DOMINIO.com` en `FROM_EMAIL`. Para recibir tickets por correo, configura el webhook de Resend apuntando a `https://TU_PROYECTO.supabase.co/functions/v1/receive-ticket-email`.

## 4. Desplegar las Edge Functions

```bash
supabase functions deploy
```

Esto despliega todas las funciones declaradas en `supabase/functions/`. Si prefieres desplegar una sola:

```bash
supabase functions deploy send-ticket-email
```

`supabase/config.toml` define qué funciones exigen JWT (`verify_jwt = true`). Las funciones de cron/backend internas validan internamente con `service_role` o secretos de Vault; no las expongas sin autenticación.

## 5. Configurar el frontend

Copia `.env.example` como `.env.local` y rellena los valores de tu proyecto:

```bash
cp .env.example .env.local
```

Variables mínimas:

```env
VITE_SUPABASE_URL=https://TU_PROYECTO.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=TU_ANON_KEY_PUBLICABLE
```

Opcionalmente, `VITE_USERBACK_TOKEN` habilita el widget de feedback. Si se deja vacío, el botón de feedback no se inicializa.

La clave publishable/anon es pública por diseño; **nunca** pongas la `service_role` en variables `VITE_*` ni subas `.env.local` al repositorio (ya está en `.gitignore`).

Ajusta la CSP en `vercel.json` si añades dominios externos: sustituye `TU_PROYECTO.supabase.co` por tu URL real en `connect-src`.

Arranca en local:

```bash
npm install
npm run dev      # http://localhost:8080
```

## 6. Desplegar en Vercel

1. En [vercel.com/new](https://vercel.com/new) importa este repositorio.
2. Vercel detecta Vite automáticamente. **Build Command** `npm run build`, **Output Directory** `dist`.
3. En *Project Settings → Environment Variables* añade las mismas variables `VITE_*` de `.env.local` para Production, Preview y Development.
4. Despliega. La SPA usa el rewrite de `vercel.json` para el enrutado del cliente.
5. Añade la URL resultante a las Redirect URLs de Supabase (paso 1) y al secret `PUBLIC_SITE_URL`.

## 7. Verificación

```bash
npm run lint            # oxlint
npx vitest run          # pruebas unitarias
npm run build           # compilación de producción
npm run test:e2e        # pruebas E2E (requieren servidor en marcha)
```

Las pruebas E2E de push requieren `npm run build` previo; consulta `tests-e2e/README.md`.

## Roles y Permisos

- **Admin**: Acceso completo a todas las funcionalidades
- **Usuario**: Acceso a dashboard, perfil, consultas, tickets
- **Cliente Helpdesk**: Acceso a crear y ver sus propios tickets

## Licencia

MIT. Consulta el archivo [LICENSE](LICENSE) para los términos completos. Puedes usar, modificar y distribuir este proyecto, incluso con fines comerciales, conservando el aviso de copyright.

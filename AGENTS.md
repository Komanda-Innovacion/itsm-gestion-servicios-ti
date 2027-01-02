# AGENTS.md - ITSM - Gestión de Servicios de TI

> **REGLA OBLIGATORIA:** **TODAS las respuestas, mensajes, comentarios de código, commits y textos de UI deben ser EN ESPAÑOL.**
> **Esta regla es inmutable.**

> **REGLA OBLIGATORIA DE UI/UX:** Antes de crear o modificar cualquier componente de interfaz se debe leer y respetar [`DESIGN_SYSTEM.md`](./DESIGN_SYSTEM.md). Sus tokens, paleta, tipografía y reglas de arquitectura UI son de cumplimiento obligatorio en toda la plataforma.

## Contexto y Stack
- **Stack**: React 18 + TypeScript + Vite+ (Rolldown) + Supabase.
- **UI**: Tailwind CSS + shadcn/ui.
- **Herramientas**: `vite-plus` (`vp`) como orquestador.
- **Gestión**: `.npmrc` con `legacy-peer-deps=true` (CRÍTICO: NO eliminar).

---

## Proyecto Supabase (BASE DE DATOS REAL)

**Project ref: `rpcivoqkuwwkyfmqprcz`** — esta es la base de datos y el
proyecto de producción de ESTE repositorio. **Todo despliegue, migración o
consulta de producción se hace aquí.**

| Dato | Valor |
| :--- | :--- |
| **Project ref** | `rpcivoqkuwwkyfmqprcz` |
| **URL de la API** | `https://rpcivoqkuwwkyfmqprcz.supabase.co` |
| **Región** | `us-east-2` |
| **Alias** | `supabase link --project-ref rpcivoqkuwwkyfmqprcz` |

Confirmado en: `vercel.json` (CSP `connect-src`), `index.html` (preconnect),
`VITE_SUPABASE_URL` del proyecto Vercel `itsm-komanda` y
`scripts/aplicar-pendientes-supabase.sh`.

### Reglas de despliegue

1. **NUNCA** usar otro project ref. En particular **`oveqaxavcsskanbsrrzx`
   ("Inventario") NO es este proyecto**: es otro proyecto de la misma
   organización y escribir en él no afecta a la app.
2. `supabase/.temp/linked-project.json` puede apuntar a otro proyecto
   (queda obsoleto). **No confíes en él**: pasa siempre `--project-ref
   rpcivoqkuwwkyfmqprcz` de forma explícita.
3. Antes de `db push` o `functions deploy`, verifica el destino:
   ```bash
   supabase db push --dry-run --include-all --project-ref rpcivoqkuwwkyfmqprcz
   ```
4. Los comandos con mutación en un proyecto alojado exigen confirmación
   (`--yes`). Úsalo solo cuando el usuario haya aprobado el despliegue.
5. Script de referencia (aplica lo pendiente y despliega funciones):
   ```bash
   SUPABASE_ACCESS_TOKEN=sbp_... bash scripts/aplicar-pendientes-supabase.sh \
     rpcivoqkuwwkyfmqprcz sb_publishable_...
   ```

---

## Comandos Principales
Toolchain: `vite-plus` (`vp`). Ejecutar desde la raíz.

| Acción | Comando | Notas |
| :--- | :--- | :--- |
| **Desarrollo** | `npm run dev` | Puerto 8080. |
| **Build** | `npm run build` | Necesario antes de E2E Push. |
| **Lint** | `npm run lint` | Usa `oxlint`. |
| **Unit Test** | `npx vitest` | Test unitarios. |
| **E2E Standard**| `npm run test:e2e` | Suite lógica (`e2e/*.e2e.ts`). |
| **E2E Push** | `npm run test:e2e:push` | Requiere `npm run build` previo. |
| **Versionado** | `npm run deploy:patch` | Bump automático. |

---

## Advertencias Críticas (No obvio)

1. **Versionado Automático (`scripts/bump-version.sh`)**:
   - Actualiza `VERSION`, `index.html`, `AppSidebar.tsx` y `CHANGELOG.md` usando `sed`.
   - **Riesgo**: Cambiar la estructura de `index.html` o `AppSidebar.tsx` puede romper las expresiones regulares del script.

2. **E2E Push Testing (`tests-e2e/push-webpush.e2e.ts`)**:
   - Requiere `npm run build` previo (`vp preview`).
   - El Service Worker no existe en dev server.
   - El navegador guarda sesión en `/tmp/tp-push-e2e-profile`. Usa `E2E_FRESH=1` para limpiar.

3. **Autenticación en Edge Functions**:
   - Funciones sensibles requieren `verify_jwt: true` en `supabase/config.toml`.
   - Las funciones de cron/backend suelen validar internamente usando secretos de Vault o `service_role`.

4. **Cliente Supabase**:
   - `src/integrations/supabase/client.ts` es generado. Contiene `anon key` pública. **No** tratar como secreto.

5. **Localización de Errores**:
   - `lint.options.typeCheck=false` en `vite.config.ts`. El linter no chequea tipos. Usar `npx tsc -p tsconfig.app.json --noEmit` para typecheck manual.

---

## Git y PRs
- **Commit/Push**: Hacer commit y push directo (`git add -A && git commit -m "..." && git push`) a menos que el flujo de trabajo del equipo dicte lo contrario (instrucción de usuario sobreescribe).
- **Mensajes**: Siempre en español (ej: `feat: agregar...`, `fix: corregir...`).

---

## Guía de Estilo
- **Nomenclatura**: PascalCase (Componentes), camelCase (hooks/func), UPPER_SNAKE_CASE (constantes).
- **No usar**: `any` (usar `unknown`), estilos inline (usar Tailwind), `console.log` (usar logger personalizado), `localStorage` para sensibles.
- **Usar**: `zod` (validación), `cn()` (Tailwind), `useQuery`/`useMutation` (React Query).

# AGENTS.md - ITSM - Gestión de Servicios de TI

> **REGLA OBLIGATORIA:** **TODAS las respuestas, mensajes, comentarios de código, commits y textos de UI deben ser EN ESPAÑOL.**
> **Esta regla es inmutable.**

## Contexto y Stack
- **Stack**: React 18 + TypeScript + Vite+ (Rolldown) + Supabase.
- **UI**: Tailwind CSS + shadcn/ui.
- **Herramientas**: `vite-plus` (`vp`) como orquestador.
- **Gestión**: `.npmrc` con `legacy-peer-deps=true` (CRÍTICO: NO eliminar).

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

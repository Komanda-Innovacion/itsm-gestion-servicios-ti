# Informe de hardening — Login ITSM

**Rama:** `hardening/design-system-login-e2e`
**Baseline de referencia:** commit `49ae37f` (no modificado)
**Alcance:** tokens de contraste, tipografía y pruebas E2E del login. Sin rediseño ni cambios en Supabase Auth, Resend, rutas o flujo OTP.

---

## 1. Auditoría (Fase 0)

### 1.1 Estado de partida

| Comprobación         | Resultado                                                                                                      |
| -------------------- | -------------------------------------------------------------------------------------------------------------- |
| Commit de referencia | `49ae37f` — `docs: documenta el design system del login y afina espaciado e identidad configurable`            |
| Rama base            | `main` limpia, sincronizada con `origin/main`                                                                  |
| Documentación        | `docs/design-system/DESIGN_SYSTEM_LOGIN.md` (386 líneas) + 18 capturas                                         |
| Pruebas unitarias    | 17 archivos, **202 pruebas** aprobadas (`npx vp test`)                                                         |
| Playwright           | **Ya instalado**: `@playwright/test@1.57.0`, `playwright@1.58.2`, Chromium en caché (`~/.cache/ms-playwright`) |
| Configuración E2E    | `playwright.config.ts` (`testDir: ./e2e`, puerto 8080) y `playwright.push.config.ts` (`tests-e2e/`)            |
| Carpeta `e2e/`       | **No existía**: el `testDir` apuntaba a un directorio vacío                                                    |
| Vitest               | Sin `test:` explícito; recoge `**/*.{test,spec}.*` (por eso los E2E usan `.e2e.ts`)                            |
| Dev server           | `vite.config.ts` → `server.port = 8080`, host `::`                                                             |

### 1.2 Carga de Inter

- `src/index.css:1`: `@import` de `Inter:wght@300;400;500;600;700` + `JetBrains Mono:400;500;600`.
- `index.html`: `preload` del mismo subconjunto de Inter.
- `tailwind.config.ts`: `fontFamily.sans = ["Inter", "sans-serif"]`.
- **No existe el peso 800.** El `h1` declaraba `font-extrabold` (800) y el navegador resolvía con 700.

### 1.3 Uso de `--muted-foreground` y `--ring`

| Token                | Definición inicial (claro / oscuro) | Consumo                                                                                                                  |
| -------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `--muted-foreground` | `225 8% 45%` / `225 8% 58%`         | `text-muted-foreground` en ~140 usos: login, tablas, formularios, pies, empty states, placeholder de `Input`             |
| `--ring`             | `184 100% 42%` / `184 100% 42%`     | `ring-ring` en `Input` y `Button`; `focus-visible:ring-primary` en `Auth.tsx` (2 botones + 5 nodos) y en otros 5 módulos |

### 1.4 Medición inicial

| Relación                                  | Claro        | Oscuro   | Umbral |
| ----------------------------------------- | ------------ | -------- | ------ |
| `--muted-foreground` sobre `--background` | **4.47:1** ✗ | 5.93:1 ✓ | 4.5:1  |
| `--muted-foreground` sobre `--muted`      | **4.08:1** ✗ | 4.70:1 ✓ | 4.5:1  |
| `--ring` sobre `--background`             | **1.81:1** ✗ | 9.26:1 ✓ | 3:1    |
| `--ring` sobre `--border`                 | **1.43:1** ✗ | —        | 3:1    |

### 1.5 Diagnóstico

1. El token de texto secundario falla AA por 0.03 en el fondo y por 0.42 sobre `--muted`; afecta a todo el sistema, no solo al login.
2. El anillo de foco claro es prácticamente invisible sobre el fondo crema (1.81:1) y desaparece sobre los bordes (1.43:1).
3. El peso 800 declarado no existe en la carga de Inter; el resultado es 700 real por sustitución del navegador.
4. La infraestructura E2E estaba instalada pero sin carpeta `e2e/` ni casos de autenticación.

Plan acordado: corregir solo los dos tokens globales (sin tocar `--primary`), alinear el peso declarado, crear la suite E2E con interceptación de red y validar sin regresiones.

---

## 2. Cambios aplicados

### 2.1 Tokens (`src/index.css`)

```diff
  /* Tema claro */
- --muted-foreground: 225 8% 45%;
+ --muted-foreground: 225 8% 41%;
- --ring: 184 100% 42%;
+ --ring: 184 100% 28%;
```

- El tema oscuro **no se modificó**: `--muted-foreground` (`225 8% 58%`) y `--ring` (`184 100% 42%`) ya cumplían.
- `--primary` permanece en `184 100% 42%`; `--sidebar-ring` y `--signal` no se tocan.
- Se añadieron comentarios con la medición junto a cada token corregido.

| Token                | Valor final claro          | Valor final oscuro         |
| -------------------- | -------------------------- | -------------------------- |
| `--muted-foreground` | `225 8% 41%` (`#606471`)   | `225 8% 58%` (`#8b909c`)   |
| `--ring`             | `184 100% 28%` (`#00858f`) | `184 100% 42%` (`#00c8d6`) |

### 2.2 Aplicación del token de foco (`src/pages/Auth.tsx`)

- `focus-visible:ring-primary` → `focus-visible:ring-ring` en el botón de envío, el de verificación y los cinco nodos del diagrama.
- No cambia tamaño, posición, color de reposo ni microinteracciones: solo el color del anillo de foco.

### 2.3 Tipografía (`src/pages/Auth.tsx`)

- `font-extrabold` → `font-bold` en el `h1`.
- Decisión: **no cargar Inter 800**. Añadir un peso extra implicaría otra petición a Google Fonts, un nuevo archivo de fuente y una variación del trazo aprobado, sin beneficio visual perceptible (el 800 declarado ya resolvía a 700). La comparación pixel a pixel confirma que el trazo no cambia.

### 2.4 Pruebas

| Archivo                              | Contenido                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/designTokensContrast.test.ts` | 8 pruebas: parsea `src/index.css` y verifica AA y 1.4.11 en ambos temas, tono cyan del anillo e inmovilidad de `--primary`                        |
| `e2e/auth-login.e2e.ts`              | 15 pruebas del login (render, identidad, temas, responsive, validación, OTP, errores, reenvío, teclado)                                           |
| `e2e/design-tokens.e2e.ts`           | 2 pruebas que leen las variables computadas en Chromium y recalculan el contraste                                                                 |
| `e2e/support/auth-mock.ts`           | Interceptación total de `*.supabase.co` y Google Fonts; contadores y payloads para aserciones                                                     |
| `playwright.config.ts`               | `testDir: ./e2e`, `testMatch: **/*.e2e.ts`, reporte `list`+`html` sin auto-apertura, timeouts explícitos, puerto configurable por `E2E_BASE_PORT` |
| `package.json`                       | Nuevo script `test:e2e`                                                                                                                           |

La suite no usa credenciales reales, no envía correos, no toca producción y no desactiva controles de seguridad. Detalle en `e2e/README.md`.

---

## 3. Validación

> Ejecutado el 4 de noviembre de 2026 en la rama `hardening/design-system-login-e2e`.

| Comprobación      | Comando                                                                                      | Resultado                                                                              |
| ----------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Pruebas unitarias | `npx vp test`                                                                                | 18 archivos / **210 pruebas** aprobadas (202 previas + 8 nuevas), 0 regresiones        |
| Pruebas E2E       | `E2E_BASE_PORT=8091 npx playwright test`                                                     | **17 pruebas** aprobadas en Chromium                                                   |
| Build             | `npm run build`                                                                              | Correcto; PWA 301 entradas precacheadas                                                |
| Lint              | `npx vp lint src/pages/Auth.tsx e2e tests/designTokensContrast.test.ts playwright.config.ts` | 0 errores                                                                              |
| Typecheck         | `npx tsc -p tsconfig.app.json --noEmit`                                                      | Sin errores en `Auth.tsx`; se mantienen los 169 errores preexistentes de otros módulos |
| Typecheck E2E     | `npx tsc --noEmit ... e2e/**`                                                                | Sin errores                                                                            |
| Temas             | Casos 3, 4, 16 y 17                                                                          | Claro y oscuro verificados                                                             |
| Responsive        | Caso 5                                                                                       | 390 / 820 / 1440 / 1920 px sin overflow horizontal                                     |

### 3.1 Evidencia visual

Capturas nuevas: `docs/design-system/capturas-hardening/`.

| Vista                  | Píxeles distintos vs baseline | Delta máx. de canal |
| ---------------------- | ----------------------------- | ------------------- |
| Claro 1440 × 900       | 0.87 %                        | 12 / 255            |
| Oscuro 1440 × 900      | 0.00 %                        | 0                   |
| Claro móvil 390 × 844  | 2.17 %                        | 12 / 255            |
| Oscuro móvil 390 × 844 | 0.11 %                        | 56 / 255            |

Las diferencias se limitan al texto que consume `--muted-foreground` y al antialiasing del `fullPage` en móvil. Estructura, rejilla, espaciado, diagrama y jerarquía permanecen idénticos.

---

## 4. Archivos modificados

```
 M package.json
 M playwright.config.ts
 M src/index.css
 M src/pages/Auth.tsx
 M docs/design-system/DESIGN_SYSTEM_LOGIN.md
 A docs/design-system/HARDENING_LOGIN.md
 A docs/design-system/capturas-hardening/*.png  (4 capturas)
 A e2e/README.md
 A e2e/auth-login.e2e.ts
 A e2e/design-tokens.e2e.ts
 A e2e/support/auth-mock.ts
 A tests/designTokensContrast.test.ts
```

No se modifica el commit `49ae37f`, no se toca `src/integrations/supabase/client.ts`, `src/types/database.ts`, `useAuthOperations` ni ninguna migración.

---

## 5. Riesgos y seguimiento

1. **Anillo sobre el botón primario:** al usar `ring-offset-2`, el anillo se separa del relleno cyan por el color de fondo; el contraste medido es el del anillo frente a la superficie adyacente. Si se desea un foco bicolor explícito, se puede añadir un `outline` de contraste en un cambio global posterior.
2. **`--ring` en oscuro coincide con `--primary`:** sobre el relleno del botón el anillo no aporta contraste cromático. No se modificó porque sobre fondo y tarjeta cumple 9.26:1 y el offset conserva la separación.
3. **Foco fuera del login:** otros cinco módulos siguen usando `focus-visible:ring-primary`. Homogeneizarlos a `ring-ring` es una tarea transversal acordada fuera de este alcance.
4. **Puerto 8080:** si está ocupado por otro servicio, usar `E2E_BASE_PORT`. Queda documentado en `e2e/README.md`.
5. **Verificación "exitosa" en E2E:** usa una sesión simulada; no sustituye una prueba real contra Supabase (sería necesario un entorno de staging dedicado).

---

## 6. Estado de integración

- Rama independiente: `hardening/design-system-login-e2e`.
- Sin merge a `main` y sin push: pendiente de revisión y autorización.

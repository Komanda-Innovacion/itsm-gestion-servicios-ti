# Casos de equivalencia del piloto (ADR-006)

Fuente: `src/pages/NotFound.tsx` y `src/components/common/AppFooter.tsx`.
Doble verificación: test unitario sobre funciones puras (`cargo test`) e
inspección del DOM real en navegador (`dx serve` + Playwright, `rust/app/verify.mjs`).

## Resultados reales (2026-12-08, Chromium sobre `dx serve`)

| ID | Entrada | Esperado | Resultado |
|---|---|---|---|
| NF-01 | `/no-existe` | Texto visible `404` | pass |
| NF-02 | `/no-existe` | Texto `Oops! Page not found` | pass |
| NF-03 | `/no-existe` | Enlace `Return to Home` con `href="/"` | pass |
| NF-01..03 | `/helpdesk/tickets/999` | Igual (catch-all anidado) | pass |
| NF-04 | `/ruta-de-prueba` | `console.error` con `404 Error: User attempted to access non-existent route: /ruta-de-prueba` | pass |
| NF-05 | `/no-existe` | Contenedor con `bg-gray-100` = `rgb(243,244,246)` | pass (estilo computado) |
| FT-01 | footer público | `ITSM - Gestión de Servicios de TI | 2018 - 2026` con clase `login-sitefoot` | pass |
| RT-01 | `/` | Muestra índice `Gestión TI`, no 404 | pass |

Resumen: **8/8 casos** (4 aserciones agrupadas en 4 entradas de `verify.mjs`),
más 6 unit tests (`cargo test`).

## Verificación disponible

```bash
# desde rust/app, con dx serve corriendo en :8090
PLAYWRIGHT_EXECUTABLE=$HOME/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome \
  node /home/elitetechmx/Documents/Desarrollo/itsm-gestion-servicios-ti/rust/app/verify.mjs
```

## Diferencias documentadas

- El original calcula el año con `new Date().getFullYear()`; el port usa
  `chrono::Local::now().year()` (feature `wasmbind`, que delega en `Date` de JS).
- El original llama `console.error` desde un `useEffect`; el port lo hace en el
  cuerpo del componente bajo `cfg(target_arch = "wasm32")`. Mensaje idéntico,
  momento de ejecución distinto.
- Las clases Tailwind del piloto son un subconjunto mínimo de `src/components/ui/`;
  se sustituirán por el build completo de Tailwind al portar esas primitivas.
- El catch-all es `/:..resto` (sintaxis de Dioxus), no `/*` como en React Router.
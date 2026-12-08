# MAPA DE MIGRACIÓN A RUST — ITSM Gestión de Servicios TI

> Objetivo acordado (2026-12-08): migrar **la lógica portátil** de la aplicación a Rust,
> conservando React/TypeScript para la UI y Supabase como backend. No se busca un binario
> puro Rust de la SPA: no hay CLI ni servidor propio detrás de un `front door`.

## Hechos del análisis (`analyze --whole-app`)

- 120.505 líneas, 111 unidades, **54 unidades `keep` (UI/React: no portables)**.
- 39 unidades `ready`: 35 son Edge Functions de Deno (async + Web APIs + sin exports → no bridgeables),
  solo unas pocas unidades del cliente son realmente portables con napi-rs.
- Dependencias sin crate (`none`/`unknown`): react-router, React Query, tiptap, pdfjs, xlsx, recharts.

## Estado

| Unidad | Ola | Estado | Gate | Notas |
|---|---|---|---|---|
| `computeEarnedPoints` (`src/types/quiz.ts`) | 0 | done | pass | 1227/1227 casos. `go` no lo activó: 4.6x más lento por el bridge. |
| `src/utils/formatters.ts` (`formatCurrency`, `formatDate`, `formatBytes`) | 0 | done (sesión actual, 2026-12-08) | pass | crate `rust/formatters-rs`; 282/282 casos, 100% cobertura, held-out OK. ADR-004 permite 7x tamaño. |

## Fuera de alcance

- UI/React (`src/components/`, `src/pages/`, `src/App.tsx`).
- Edge Functions de Deno (`supabase/functions/`) — runtime y Web APIs, no bridgeables.
- Service Worker (`src/push-sw.ts`) — depende de Workbox.

## Checkpoints

- Reportar después de cada unidad con `gate` + `diff`.
- No se propone `app lift`: la app es una SPA, no un binario Rust.

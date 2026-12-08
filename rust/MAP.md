# MAPA DE MIGRACIÓN A RUST — ITSM Gestión de Servicios TI

> Objetivo acordado (2026-12-08, ADR-005): migrar **toda la UI** a Rust compilado a
> WebAssembly con **Dioxus**, conservando Supabase como backend. ADR-001 queda
> parcialmente superado: la UI ya no se mantiene en React. El trabajo previo de
> lógica portada se conserva como referencia/dependencia, no se descarta.

## Hechos del análisis (`analyze --whole-app`, 2026-12-08)

- 120.505 líneas, 111 unidades, 213 archivos fuente, 29 archivos de test.
- 372 archivos UI (`.tsx`); 54 unidades marcadas originalmente `keep` (UI/React).
- 39 unidades `ready`, 18 `caution`, 0 `blocked`, 0 errores de parseo.
- Dependencias sin crate (`none`/`unknown`): `@supabase/supabase-js`, Radix,
  `@tanstack/react-query`, tiptap, pdfjs, xlsx, recharts, framer-motion, tesseract.js,
  mammoth, jspdf, jszip, workbox, OpenTelemetry JS.
- `start_here` del analizador: `supabase/functions/send-push-notification/`,
  `src/config/`, `src/integrations/otel/`, `src/services/`, `src/utils/`,
  `supabase/functions/_shared/`, `src/types/`.

## ADRs

- ADR-001 (parcialmente superado por ADR-005): migrar solo lógica portátil con napi-rs.
- ADR-002: equivalencia exacta de valores y errores; sin tolerancias.
- ADR-003: bindings como API pública estable; el llamador decide el cambio.
- ADR-004: hasta 7x de líneas para `src/utils/formatters.ts`.
- ADR-005: UI a Rust/WASM con Dioxus; prevalece sobre ADR-001.
- ADR-006: equivalencia de UI aplicada a rutas, textos, estados y accesibilidad.

## Estado de unidades portadas (lógica, trabajo previo)

| Unidad | Ola | Estado | Gate | Notas |
|---|---|---|---|---|
| `computeEarnedPoints` (`src/types/quiz.ts`) | 0 | done | pass | 1227/1227 casos. `go` no lo activó: 4.6x más lento por el bridge. |
| `src/utils/formatters.ts` | 0 | done | pass | crate `rust/formatters-rs`; 282/282 casos, 100% cobertura, held-out OK. ADR-004 permite 7x tamaño. |

## Olas de migración de UI (plan)

La numeración sigue el orden de dependencias del analizador (ola baja = sin
dependencias de UI pendientes). Cada ola se cierra con `gate` + `app replay`.

| Ola | Unidad | LOC | Archivos | Estado |
|---|---|---|---|---|
| 3 | `src/contexts/` | 414 | 2 | open — bloqueado: depende de Supabase desde WASM (ADR-008) |
| 3 | `src/hooks/` (subunidad pura) | 155 | 4 | done (sesión 2026-12-08) | build + test (23/23) + clippy + fmt + DOM Playwright (6/6, UM-01 en ambos viewports) |
| 3 | `src/hooks/` (resto: React Query / Supabase / servicios) | 2.344 | 19 | open — bloqueado: ADR-007 y ADR-008 |
| 4 | `src/components/ui/` | 4.581 | 53 | open |
| 4 | `src/components/auth/` | 91 | 1 | open |
| 4 | `src/App.tsx` (front door / router) | 285 | 1 | done (piloto) | Sesión 2026-12-08: front door Dioxus, `/` + catch-all `/:..resto`, port de NotFound y AppFooter. build + test (6/6) + clippy + DOM Playwright (8/8) pass. |
| 5 | `src/components/common/` | 503 | 5 | open |
| 5 | `src/components/assets/` | 838 | 5 | open |
| 5 | `src/components/quiz/` | 431 | 5 | open |
| 5 | `src/pages/` | 8.694 | 25 | open |
| 5 | `src/components/helpdesk/` | 5.296 | 25 | open |
| 6 | `src/components/acuerdos/` | 1.970 | 8 | open |
| 6 | `src/components/servicios/` | 1.231 | 12 | open |
| 7+ | `src/pages/**/` (acuerdos, endpoints, helpdesk, mantenimiento, etc.) | — | — | open |
| 9 | `src/App.tsx` (lift: quitar fallback) | 285 | 1 | open |

## Checkpoints de esta sesión

- [x] ADR-005 y ADR-006 escritos; MAP reescrito al objetivo WASM full.
- [x] Investigación de Dioxus (`rust/research/dioxus-web.md`): estable 0.7.10, no 0.8.x.
- [x] Piloto: esqueleto Dioxus WASM + NotFound + AppFooter + router. `cargo build --target wasm32-unknown-unknown`, `cargo test` (6/6), `cargo clippy -D warnings`.
- [x] Verificación visual en navegador con `dx serve` 0.7.11 + Playwright: 8/8 casos DOM (`rust/app/verify.mjs`).
- [x] `rust/HANDOFF.md` para la sesión siguiente.

## Fuera de alcance

- Edge Functions de Deno (`supabase/functions/`) — siguen en Deno como backend.
- Service Worker (`src/push-sw.ts`) — se evalúa por separado al migrar PWA.
- Cambios en el esquema de Supabase.

## Checkpoints generales

- Reportar después de cada unidad con `gate` + `diff` + `app replay`.
- Un front door Dioxus serve de entrada hasta que el último fallback desaparezca.
- La migración completa no cabe en una sesión: se reporta avance y fallback rate.

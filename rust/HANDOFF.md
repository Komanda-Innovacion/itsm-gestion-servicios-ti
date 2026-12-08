# HANDOFF — Migración UI a Rust/WASM

Sesión: 2026-12-08. Objetivo (ADR-005): reescribir toda la UI en Rust con Dioxus.

## Dónde estamos

- Front door Dioxus creado en `rust/app/` con Dioxus **0.7.10** estable
  (0.8.0-alpha.4 existe pero es alpha; decisión documentada en `research/dioxus-web.md`).
- Piloto migrado: `src/pages/NotFound.tsx` + `src/components/common/AppFooter.tsx`
  + router mínimo (`/` y catch-all `/:..resto`).
- Verificaciones pasadas, todas reales:
  - `cargo build --target wasm32-unknown-unknown` ✅
  - `cargo test` → 6/6 ✅ (incluye rutas inexistentes anidadas)
  - `cargo clippy --target wasm32-unknown-unknown -- -D warnings` ✅
  - `dx serve` (CLI 0.7.11) + Playwright sobre Chromium: **8/8 casos DOM** ✅
    (`rust/app/verify.mjs`; estilos computados, catch-all, console.error, footer).

## Archivos nuevos

- `rust/DECISIONS.md`: ADR-005 y ADR-006.
- `rust/MAP.md`: reescrito con olas de UI y estado del piloto.
- `rust/research/dioxus-web.md`: investigación con fuentes primarias.
- `rust/app/`: crate front door (`src/`, `assets/tailwind.css`, `index.html`,
  `Dioxus.toml`, `CASES.md`, `verify.mjs`, `screenshot.mjs`).

## Siguiente paso

1. **Decisión del usuario (bloquea todo lo demás):** ADR-007/ADR-008. Ningún
   crate de Supabase compila a WASM (`rust/research/supabase-desde-wasm.md`).
   Alternativas y su coste están en "Riesgos" de este archivo.
2. Con Supabase resuelto: ola 3 restante (19 hooks con React Query, 2 contextos).
3. Luego ola 4: `src/components/ui/` (4.581 LOC, 53 archivos, fan-in 49) y
   `src/components/auth/`.
4. Ola 5+: pantallas.

## Decisiones que rigen el trabajo

- ADR-002: equivalencia exacta de texto/estados; sin tolerancias.
- ADR-005: UI en Rust/WASM; React queda solo como referencia hasta el lift.
- ADR-006: equivalencia aplicada a rutas, textos y accesibilidad.
- ADR-008: hooks puros portados con lógica verificable separada del envoltorio web.

## Riesgos abiertos

1. **Capa de datos (bloqueante).** `@tanstack/react-query` y `@supabase/supabase-js`
   no tienen sustituto en Rust/WASM:
   - (a) Cliente propio con `reqwest` + `serde` sobre REST/Auth/Storage de Supabase.
     Pros: sin dependencia opaca, control total, stack que Dioxus ya recomienda.
     Contras: hay que reimplementar refresco de JWT, RLS con token de usuario,
     `onAuthStateChange`, Storage firmado y manejo de errores de PostgREST.
   - (b) Fachada fina sobre las Edge Functions de Supabase (ya hay 40+) como API
     estable desde Rust. Pros: contrato pequeño y versionado; Contras: no cubre
     Realtime ni Storage directo; hay que escribir funciones nuevas para lo que falte.
   - (c) Reimplementar el cliente con `web-sys` (`fetch`) a mano. Pros: sin deps;
     Contras: más código propio y más superficie de error.
2. Primitivas sin equivalente: Radix (53 archivos de `components/ui/`), Tiptap,
   Recharts, framer-motion, pdfjs, tesseract, xlsx.
3. Los crates napi-rs existentes (`rust/compute-earned-points-rs`,
   `rust/formatters-rs`) se conservan pero no son el destino de la UI.

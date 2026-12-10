# DECISIONES (ADR)

## ADR-001: Alcance de la migración
Status: accepted (2026-12-08)
Context: la app es una SPA React de 120k líneas con 54 unidades UI marcadas `keep` y 35 Edge Functions Deno no bridgeables. No hay CLI ni servidor propio para un `front door` de Rust.
Decision: migrar solo la lógica portátil del cliente con napi-rs, unidad por unidad, con `gate` por unidad. La UI sigue en React/TS y Supabase sigue siendo el backend.
Consequences: no se produce un binario Rust puro; no aplica `app lift`. Cada unidad portada queda disponible como módulo shadow/binding y el llamador decide cuándo usarla.

## ADR-002: Equivalencia
Status: accepted (2026-12-08)
Context: los casos se graban del comportamiento real de la función original.
Decision: coincidencia exacta de valores y errores; sin tolerancia de flotantes ni normalizaciones. Las diferencias se corrigen en el port, nunca en la grabación.
Consequences: `diff` debe dar N/N y `gate` debe pasar sin flags de relajación.

## ADR-003: End state de los bindings
Status: accepted (2026-12-08)
Context: los callers siguen importando las funciones desde TS.
Decision: `bindings` — la superficie del binding es API pública estable; los callers pueden usar el módulo Rust sin borrar el original.
Consequences: no se usa `enable` que edite fuentes sin aprobación; el cambio en el llamador se decide por separado.

## ADR-004: Tamaño permitido para `src/utils/formatters.ts`
Status: accepted (2026-12-08)
Context: el puerto reproduce `Intl.NumberFormat("es-MX")` (redondeo ICU y agrupación en magnitudes grandes), el parseo de fechas de V8 y la zona `America/Mazatlan`, y el comportamiento de `formatBytes` con NaN/Infinity. El gate mide 112 líneas de Rust frente a 17 de TS (6.6x), por encima del límite por defecto de 3x+50. El usuario autorizó explícitamente una decisión de tamaño.
Decision: permitir hasta 7x el número de líneas originales para esta unidad, sin relajar ninguna otra comprobación del gate.
Consequences: `gate` debe seguir pasando diff exacto, held-out, fmt, clippy y tests; el incremento está documentado y es reversible retirando esta ADR y la entrada `[[size]]`.

## ADR-005: La UI se migra a Rust/WASM y Dioxus prevalece sobre ADR-001
Status: accepted (2026-12-08). Supersede parcialmente ADR-001.
Context: el usuario pidió explícitamente reescribir toda la UI en Rust y confirmó el alcance como WASM full, eligiendo Dioxus como framework y Migración completa como entregable. ADR-001 había decidido conservar React/TS para la UI y portar solo lógica con napi-rs; esa decisión ya no representa el objetivo acordado.
Decision: el destino de la UI es una SPA compilada a WebAssembly con Dioxus. Se conserva el trabajo previo de `rust/` (los crates de lógica portada siguen siendo válidos como referencia y posibles dependencias), pero el objetivo de la migración es sustituir la UI React por UI Rust, pantalla por pantalla, con front door y verificaciones por unidad. Supabase permanece como backend.
Consequences: las 372 unidades UI dejan de ser `keep` y pasan a formar parte del plan de migración; el plan `MAP.md` se reescribe con olas de UI. Los crates napi-rs existentes no se descartan, pero dejan de ser el fin del port. La migración completa excede una sesión: se ejecuta por olas verificables y se reporta fallback rate tras cada checkpoint.

## ADR-006: Equivalencia visual y funcional de la UI migrada
Status: accepted (2026-12-08)
Context: en UI no basta con comparar valores de retorno: hay que preservar rutas, textos, estados y estructura accesible. El proyecto ya usa Tailwind + shadcn/ui + Radix, que no tienen equivalente 1:1 en el ecosistema Dioxus.
Decision: la barra de equivalencia es la misma que ADR-002 (coincidencia exacta de comportamiento observable), aplicada a rutas, textos visibles, estados de interacción y atributos accesibles. Las primitivas visuales se reimplementan en Rust con Tailwind servido como CSS estático; se documenta cada diferencia que no sea traducible.
Consequences: cada pantalla portada se comprueba con casos grabados de la UI original y `app replay` antes de declararla completa. No se relaja la equivalencia para acelerar el port.

## ADR-007: Capa de datos propia con `reqwest` + `serde` sobre Supabase
Status: accepted (2026-12-08)
Context: 19 de los 23 hooks de `src/hooks/` dependen de `@tanstack/react-query` y 5 de `@supabase/supabase-js`; ninguna tiene crate ni equivalente en Rust/WASM (fit `unknown`). Verificado con fuentes primarias (`rust/research/supabase-desde-wasm.md`): **ningún** crate de Supabase compila hoy a `wasm32-unknown-unknown` — `supabase-rp`, `rp-supabase-client`, `rp-supabase-auth`, `rust_supabase_sdk`, `supabase-rust-gftd` y `postgrest` dependen todos de `tokio` y TLS nativo sin feature wasm.
Decision: escribir un cliente propio y delgado en Rust sobre las APIs HTTP de Supabase (PostgREST, GoTrue/Auth, Storage, Edge Functions) usando `reqwest` + `serde`, el stack que la documentación oficial de Dioxus recomienda para WASM. No se usa ningún SDK de terceros para Supabase. Las políticas RLS se respetan enviando el JWT del usuario en cada petición.
Consequences: hay que implementar y verificar refresco de token, `onAuthStateChange`, Storage firmado y el mapeo de errores de PostgREST; esa superficie es nuestra y queda cubierta por pruebas. `reqwest` debe compilar a `wasm32-unknown-unknown` (verificación en curso, `rust/research/reqwest-wasm32.md`).

## ADR-008: La subunidad pura de la ola 3 está portada y verificada
Status: accepted (2026-12-08)
Context: 4 hooks (155 LOC) no dependen de React Query ni de Supabase: `useDebounce`, `useDebounceSubmit`, `useIsMobile`, `usePaginationState`, más las constantes de `src/types/pagination.ts`.
Decision: portar la lógica de decisión como funciones puras en `rust/app/src/hooks/pura.rs` (verificables en cualquier target) y los envoltorios que llaman a APIs del navegador en `rust/app/src/hooks/mod.rs`, compilados solo para `wasm32-unknown-unknown`. Fuera de WASM los envoltorios degradan a versiones sin temporizador para no romper `cargo test` nativo.
Consequences: la ola 3 queda `done-parcial`. Los hooks con temporizador (`use_debounce`, `use_debounce_submit`) quedan verificados solo por su lógica pura hasta que un formulario los consuma; `expect(dead_code)` los destapa con una razón que indica la ola que los consume.

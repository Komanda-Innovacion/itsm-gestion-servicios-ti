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

# HANDOFF — Migración UI a Rust/WASM

Sesiones: 2026-12-08 (piloto), 2026-12-09 (ola 3 y ola 4).
Objetivo (ADR-005): reescribir toda la UI en Rust con Dioxus.

## Dónde estamos

- Front door Dioxus en `rust/app/`, Dioxus **0.7.10** estable (`dx` 0.7.11).
- **Ola 3 (subunidad pura)**: 4 hooks / 155 LOC portados (`useDebounce`,
  `useDebounceSubmit`, `useIsMobile`, `usePaginationState`) + `types/pagination`.
  Lógica pura en `src/hooks/pura.rs`, envoltorios web en `src/hooks/mod.rs`.
- **Ola 4 (subunidad base)**: 4 primitivas / 120 LOC portadas
  (`Button` 6 variantes x 4 tamaños, `Input`, `Badge` 4 variantes, `Label`)
  más los helpers `cn`/`cva` en `src/util/utils.rs`.
- **Ola 4 (separator, skeleton, card, table)**: 280 LOC, 9 archivos.
  `Separator` (orientación H/V), `Skeleton`, `Card` (5 sub-partes), `Table` (8 sub-partes).
- **Ola 4 (progress, avatar, switch, checkbox, radio-group, toast, tooltip, popover)**: 620 LOC, 8 archivos.
  `Progress`, `Avatar` (3 sub-partes), `Switch`, `Checkbox`, `RadioGroup` (2 sub-partes),
  `Toast` (6 sub-partes), `Tooltip` (3 sub-partes), `Popover` (3 sub-partes).
- **Ola 4 (dialog)**: 240 LOC, 1 archivo.
  `Dialog` (11 sub-partes: Root, Trigger, Portal, Overlay, Close, Content, Header, Footer, Title, Description).
- Piloto de la sesión anterior intacto: `NotFound.tsx`, `AppFooter.tsx`,
  router `/` + catch-all `/:..resto`, pantalla de índice.
- Vitrina de primitivas en `/vitrina` (`src/pages/vitrina.rs`): página de
  verificación ADR-006, equivalente al Storybook del original.

## Verificaciones reales (2026-12-10)

| Comprobación | Resultado |
|---|---|
| `cargo fmt --check` | PASS |
| `cargo build --target wasm32-unknown-unknown` | PASS |
| `cargo test` | 86/86 PASS |
| `cargo clippy -- -D warnings` | PASS |
| `dx serve` + Playwright | 15/15 casos DOM (404, índice, vitrina, viewports) |
| `reqwest` 0.13.5 a wasm32 | compila (spike real) |

## Archivos

- `rust/DECISIONS.md`: ADR-005, ADR-006, ADR-007, ADR-008.
- `rust/MAP.md`: olas y estado.
- `rust/research/dioxus-web.md`: Dioxus 0.7.10 estable, no 0.8.
- `rust/research/supabase-desde-wasm.md`: ningún crate de Supabase compila a WASM.
- `rust/app/`: crate con `src/`, `assets/tailwind.css`, `index.html`,
  `Dioxus.toml`, `CASES.md`, `verify.mjs`, `screenshot.mjs`.

## Siguiente paso

1. Continuar la ola 4 con las 31 primitivas restantes. Orden por independencia:
   `Select` (12 sub-partes), `DropdownMenu` (14 sub-partes), `Tabs` (4 sub-partes),
   `Accordion` (4 sub-partes), `Dialog` ✅, `AlertDialog`, `AlertDialogTrigger`,
   `AlertDialogContent`, `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`,
   `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioItem`,
   `DropdownMenuSeparator`, `DropdownMenuLabel`, `HoverCard`, `HoverCardTrigger`,
   `HoverCardContent`, `ScrollArea`, `ScrollBar`, `ResizablePanelGroup`,
   `ResizablePanel`, `ResizableHandle`, `Avatar` ✅, `Badge` ✅, `Button` ✅,
   `Button` variants, `Calendar`, `Carousel`, `Chart`, `Checkbox` ✅, `Collapsible`,
   `Combobox`, `Command`, `ContextMenu`, `Drawer`, `Form`, `FormField`, `FormItem`,
   `FormLabel`, `FormControl`, `FormDescription`, `FormMessage`, `HoverCard`,
   `Input` ✅, `InputOTP`, `Label` ✅, `Menubar`, `NavigationMenu`,
   `Pagination`, `Popover` ✅, `Progress` ✅, `RadioGroup` ✅, `ScrollArea`,
   `Select`, `Separator` ✅, `Sheet`, `Sidebar`, `Skeleton` ✅, `Slider`,
   `Sonner`, `Switch` ✅, `Table` ✅, `Tabs`, `Textarea`, `Toast` ✅, `Toaster`,
   `Toggle`, `ToggleGroup`, `Tooltip` ✅.

2. Al cerrar la ola 4: ola 5 (`components/common`, `components/auth`).

3. Con ADR-007 aceptado, construir el cliente Supabase con `reqwest` + `serde`
   antes de portar los 19 hooks bloqueados y los contextos.

## Decisiones que rigen el trabajo

- ADR-002: equivalencia exacta de texto/estados; sin tolerancias.
- ADR-005: UI en Rust/WASM; React queda como referencia hasta el lift.
- ADR-006: equivalencia aplicada a rutas, textos y accesibilidad.
- ADR-007: capa de datos propia con `reqwest` + `serde` sobre Supabase.
- ADR-008: hooks puros con lógica separada del envoltorio web.

## Diferencias documentadas acumuladas

- `asChild` (Radix `Slot`) no existe en Dioxus: `Button` no lo expone; para
  enlaces se porta un componente propio o se pasa el `<a>` como hijo.
- `forwardRef` no aplica: el nodo se obtiene con `use_ref` si hace falta.
- `cn` acepta solo cadenas; `clsx` admitía además objetos y arrays, que en Rust
  se modelan antes de llamarla.
- `tailwind-merge` no se usa: la CLI de Tailwind resuelve conflictos por orden
  en el CSS final.

## Riesgos abiertos

- 31 primitivas restantes de `components/ui/` (3.321 LOC), incluidas las que
  dependen de Radix (`Dialog` ✅, `Select`, `DropdownMenu`, `Popover` ✅, `Tooltip` ✅).
- Sin equivalente en Rust/WASM: Tiptap, Recharts, framer-motion, pdfjs,
  tesseract, xlsx.
- Cliente Supabase por escribir y verificar (refresco de JWT, RLS con token de
  usuario, `onAuthStateChange`, Storage firmado, errores de PostgREST).
- Los crates napi-rs (`compute-earned-points-rs`, `formatters-rs`) se conservan
  como referencia, no son el destino de la UI.
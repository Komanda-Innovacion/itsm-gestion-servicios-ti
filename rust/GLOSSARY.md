# GLOSARIO

| Término original | Significado | Nombre en Rust |
|---|---|---|
| `formatBytes` | Formatea un número de bytes a `"N Unidad"` con base 1024 | `format_bytes` |
| `formatCurrency` | Formatea MXN con `Intl.NumberFormat("es-MX")` | `format_currency` |
| `formatDate` | Formatea fecha en zona horaria configurada | `format_date` |
| `computeEarnedPoints` | Puntos de trivia según tiempo de respuesta | `compute_earned_points` |
| `limitMs` | Tiempo límite de la pregunta en ms | `limit_ms` |
| `responseMs` | Tiempo de respuesta en ms | `response_ms` |
| `AppFooter` | Pie de página de la app, variantes `public`/`app` | `AppFooter` / `Variante` (`Publico`, `App`) |
| `NotFound` | Pantalla 404 de React Router (`path="*"`) | `NotFound` (componente Dioxus) |
| `<Routes>` / `<Route path>` | Definición de rutas de React Router | `enum Route` + `#[derive(Routable)]` + `#[route("/...")]` |
| `path="*"` | Comodín de React Router (cualquier ruta) | `#[route("/:..resto")]` (catch-all de Dioxus) |
| `useLocation().pathname` | Ruta actual en React Router | `use_route::<Route>()` o campo del catch-all |
| `useState` | Estado local de React | `use_signal` / `Signal<T>` |
| `useMemo` | Valor derivado memoizado | `use_memo` |
| `useEffect` | Efecto secundario tras render | `use_effect` |
| `use_is_mobile` / `useIsMobile` | ¿El viewport es menor a 768px? | `use_is_mobile` / `es_mobile` |
| `useDebounce` | Retrasa la publicación de un valor | `use_debounce` |
| `useDebounceSubmit` | Limita envíos consecutivos de formularios | `use_debounce_submit` / `EstadoEnvio` |
| `usePaginationState` | Estado de paginación con tamaño persistido | `hooks::pura::leer_page_size` |
| `cn` / `clsx` + `tailwind-merge` | Compone clases CSS condicionales | `util::utils::cn` |
| `cva` | Clases base + variantes | `util::utils::cva` |
| `Button` / `ButtonProps` | Botón con variantes y tamaños | `components::ui::button::Button` |
| `Input` | Campo de texto | `components::ui::input::Input` |
| `Badge` | Etiqueta compacta | `components::ui::badge::Badge` |
| `Label` | Etiqueta de formulario | `components::ui::label::Label` |
| `Dialog` | Modal/dialog | `components::ui::dialog::Dialog` |
| `rsx!` | — | Marcado de UI de Dioxus (equivalente a JSX) |
| `asset!()` | — | Referencia a asset estático (tailwind.css, imágenes) |

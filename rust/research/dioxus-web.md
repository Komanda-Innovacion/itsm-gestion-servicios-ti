# Investigación: Dioxus para SPA web compilada a WASM

**Fecha de la consulta:** 2026-12-08
**Fuentes:** crates.io API, docs.rs, repositorio `DioxusLabs/dioxus` (rama `main`) y `DioxusLabs/docsite` (rama `main`).
**Idioma:** español.

---

## 0. ACLARACIÓN CRÍTICA: no existe Dioxus 0.8.x estable

La premisa de la consulta («versión actual de Dioxus (0.8.x)») es parcialmente incorrecta. Con fuentes primarias:

| Crate | Versión estable actual | Versión máxima publicada | RS / Edición |
|---|---|---|---|
| `dioxus` | **0.7.10** (2026-07-30) | **0.8.0-alpha.4** (2026-11-27) | 0.8 alpha: Rust 1.85, edición 2024 |
| `dioxus-router` | **0.7.10** (2026-07-30) | **0.8.0-alpha.4** (2026-11-27) | edición 2024 |
| `dioxus-cli` (`dx`) | **0.7.11** (2026-11-27) | **0.8.0-alpha.4** (2026-11-27) | 0.7.11: Rust 1.82; 0.8 alpha.4: Rust 1.93 |

Fuentes:
- https://crates.io/api/v1/crates/dioxus (`default_version: 0.7.10`, `max_stable_version: 0.7.10`, `max_version: 0.8.0-alpha.4`)
- https://crates.io/api/v1/crates/dioxus-router
- https://crates.io/api/v1/crates/dioxus-cli (`newest_version: 0.7.11`)
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/Cargo.toml → `[workspace.package] version = "0.8.0-alpha.4"`; las dependencias internas usan `version = "=0.8.0-alpha.4"` (pin exacto).
- https://dioxuslabs.com/learn/0.7/getting_started/ → el sitio oficial dice «Using Stable Version 0.7.0» y no ofrece documentación 0.8.

**Conclusión práctica:** para un proyecto real hoy, usar `dioxus = "0.7"` / `dioxus-cli` 0.7.11. Para trabajar con 0.8 hay que fijar explícitamente `=0.8.0-alpha.4` en **todos** los crates Dioxus y usar `dx` 0.8.0-alpha.4 (que exige Rust ≥ 1.93). El resto de este documento da **ambas** variantes cuando difieren, y marca «no verificado» lo que no pude confirmar.

**Advertencia sobre el template oficial:** `https://raw.githubusercontent.com/DioxusLabs/dioxus-template/main/Web/Cargo.toml` todavía genera `dioxus = { version = "0.5", features = ["web"] }`. Es plantilla rezagada; no copiar sus versiones literalmente.

---

## 1. Cargo.toml mínimo para SPA web

### Opción recomendada (estable 0.7.10)

```toml
[package]
name = "mi-spa"
version = "0.1.0"
edition = "2021"

[dependencies]
dioxus = { version = "0.7", features = ["web"] }
```

### Opción 0.8.0-alpha.4 (pin exacto, obligatorio por las dependencias internas `=0.8.0-alpha.4`)

```toml
[package]
name = "mi-spa"
version = "0.1.0"
edition = "2024"

[dependencies]
dioxus = { version = "=0.8.0-alpha.4", features = ["web"] }
```

**Hechos verificados sobre features:**
- No existe una feature llamada `dioxus`. La feature correcta es **`web`**. El crate `dioxus-web` se activa transitivamente: `web = ["dep:dioxus-web", ..., "dioxus-config-macro/web", "dep:dioxus-cli-config", ...]` (crates.io API, versión 0.8.0-alpha.4). En 0.7.10 la definición es equivalente.
- `default = ["launch", "devtools", "logger", "lib"]`. `lib` a su vez incluye `macro`, `html`, `signals`, `hooks`, `mounted`, `document`, `asset`, `warnings`, `cli-config`. Por eso `rsx!`, `#[component]`, `use_signal`, `use_memo`, `use_effect` y `asset!` están disponibles sin activar nada más.
- Feature `minimal = ["macro", "html", "signals", "hooks", "launch"]` existe si se quiere prescindir de `logger`/`devtools`.
- `router` es una feature separada que re-exporta `dioxus-router`; alternativamente se declara `dioxus-router` directamente.
- La documentación oficial confirma: «To run on the Web, your app must be compiled to WebAssembly and depend on the `dioxus` and `dioxus-web` crates» (https://dioxuslabs.com/learn/0.7/guides/platforms/web.md). En la práctica basta `dioxus` con `features = ["web"]`, porque re-exporta `dioxus_web` (`pub use dioxus_web as web;` en docs.rs).
- Patrón real del repo (barebones-template): `dioxus = { workspace = true, features = [] }` con `[features] default = ["web"]; web = ["dioxus/web"]`.
  https://raw.githubusercontent.com/DioxusLabs/dioxus/main/packages/playwright-tests/barebones-template/Cargo.toml

**Rust:** instalar目标 `rustup target add wasm32-unknown-unknown` (guía oficial, https://dioxuslabs.com/learn/0.7/getting_started/).

---

## 2. Inicialización en WASM: `launch`, no `#[wasm_bindgen]`

**Hecho verificado:** se usa un `fn main()` normal con `dioxus::launch(App)`. **No** se escribe `#[wasm_bindgen]`, ni se llama a `render` directamente. El README de docs.rs muestra exactamente esto tanto en 0.7.10 como en 0.8.0-alpha.4:

```rust
use dioxus::prelude::*;

fn main() {
    dioxus::launch(app);
}

fn app() -> Element {
    let mut count = use_signal(|| 0);
    rsx! {
        h1 { "High-Five counter: {count}" }
        button { onclick: move |_| count += 1, "Up high!" }
        button { onclick: move |_| count -= 1, "Down low!" }
    }
}
```

Fuentes:
- https://docs.rs/dioxus/0.8.0-alpha.4/dioxus/
- https://docs.rs/dioxus/0.7.10/dioxus/

**Rol de `launch` (docs.rs 0.8.0-alpha.4):**
> «Launch your Dioxus application with the given root component, context and config. The platform will be determined from cargo features.»

Firma relevante: `pub fn launch(app: fn() -> Element) -> !` (existe también `LaunchBuilder` para inyectar contexto/config). La plataforma se elige por features: `web`, `desktop`, `fullstack`, `liveview`, `server`, `mobile`, `native`. Es decir, **el mismo `main` sirve para nativo y WASM**; no hay código condicional por plataforma.

**Sobre `DioxusApp`:** **no verificado**. No aparece como símbolo público en docs.rs de `dioxus` 0.7.10 ni 0.8.0-alpha.4, ni en la documentación oficial. El único `main` que genera `dx new` es el mostrado arriba. No usar `DioxusApp`.

**Sobre `render`:** existe `dioxus_web::render` a bajo nivel (y `VirtualDom::render_*`), pero **no** es el flujo oficial para una SPA; la API pública recomendada es `launch`. Confirmado por todos los ejemplos del repo (`examples/04-managing-state/*.rs`, `examples/06-routing/simple_router.rs`, etc.).

**Nota 0.6 → 0.7/0.8:** en 0.7 se eliminó el crate `dioxus-lib`; se importa todo desde `dioxus::prelude::*`. Además se sacaron del prelude `use_drop`, `Runtime`, `queue_effect`, `provide_root_context` (hay que importarlos explícitamente). Fuente: https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/migration/to_07.md

---

## 3. RSX y componentes

Sintaxis vigente (idéntica en 0.7 y 0.8-alpha, ejemplos reales de `main`):

```rust
use dioxus::prelude::*;

fn app() -> Element {
    rsx! {
        div { "hola" }
    }
}

#[component]
fn Saludo(nombre: String, activo: bool) -> Element {
    rsx! {
        div {
            class: if activo { "activo" },
            "Hola, {nombre}"
        }
    }
}
```

Uso: `Saludo { nombre: "Ada".to_string(), activo: true }`.

**Hechos verificados:**
- `rsx! { div { "hola" } }` es la sintaxis actual (docs.rs front page; ejemplos del repo).
- `#[component]` es el macro correcto; las props son argumentos de la función, sin struct de props manual.
- Las props pueden ser valores o signals: `Child { count: doubled_count() }` y `Child { count: doubled_count }`, donde `fn Child(mut count: ReadSignal<i32>) -> Element`.
  Fuente: https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/04-managing-state/signals.rs
- Interpolación con `{expresion}`; atributos condicionales con `class: if cond { "..." }`; `for` y `if` directamente dentro de `rsx!`.
  Fuente: https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/10-integrations/tailwind/src/main.rs
- No se requiere `cx: Scope` (eso era 0.3/0.4). Confirmado por todos los ejemplos 0.7/0.8.

---

## 4. Enrutado

### Versión compatible
- Estable: `dioxus-router = "0.7"` (o `dioxus = { version = "0.7", features = ["router"] }`).
- Alpha: **`dioxus-router = "=0.8.0-alpha.4"`**, o `dioxus = { ..., features = ["router"] }`. Ambos publicados el mismo día; el workspace los pins con `=`.

### Ejemplo mínimo real que compila (copiado de `examples/06-routing/simple_router.rs` de `main`, es decir 0.8-alpha.4)

```rust
use dioxus::prelude::*;

fn main() {
    dioxus::launch(|| rsx! { Router::<Route> {} });
}

#[rustfmt::skip]
#[derive(Routable, Clone, PartialEq)]
enum Route {
    #[layout(Nav)]
        #[route("/")]
        Homepage {},
        #[route("/blog/:id")]
        Blog { id: String },
}

#[component]
fn Homepage() -> Element {
    rsx! { h1 { "Welcome home" } }
}

#[component]
fn Blog(id: String) -> Element {
    rsx! {
        h1 { "How to make: " }
        p { "{id}" }
    }
}

#[component]
fn Nav() -> Element {
    rsx! {
        nav {
            li { Link { to: Route::Homepage {}, "Go home" } }
            li { Link { to: Route::Blog { id: "Brownies".to_string() }, "Learn Brownies" } }
        }
        div { Outlet::<Route> {} }
    }
}
```

Fuente: https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/06-routing/simple_router.rs
También disponible en docs.rs: https://docs.rs/dioxus-router/0.8.0-alpha.4/dioxus_router/ (mismo patrón con `#[nest("/blog")]`, `#[layout(...)]`, `#[end_layout]`, `#[end_nest]`, `Link`, `Outlet`).

### Cambios 0.6 → 0.7/0.8 y detalle importante
- **`use_router` está DEPRECADO en 0.8.0-alpha.4.** docs.rs lista los hooks: `router`, `try_router`, `use_navigator`, `use_route`, y `use_router` marcado como `Deprecated`. Reemplazo: **`use_route()`** para leer la ruta actual y **`use_navigator()`** para navegar.
  Fuente: https://docs.rs/dioxus-router/0.8.0-alpha.4/dioxus_router/hooks/
  En 0.7.10 `use_router` aún existe sin esa marca (verificar en docs.rs de esa versión si se necesita compatibilidad estricta).
- En 0.8-alpha.4 el derive se llama `Routable` y vive en el prelude de `dioxus` (re-exportado). No se necesita `use dioxus_router::prelude::*` en los ejemplos oficiales.
- Rutas dinámicas: `#[route("/blog/:id")]` y el campo `id: String` (o `usize`, etc.). Los tipos deben implementar `FromStr`/serialización; el derive genera conversión typesafe.
- `Link { to: Route::... }` es typesafe. `Outlet::<Route>{}` renderiza el hijo del layout.
- **Bundle splitting (solo 0.8-alpha, opcional):** requiere `dioxus = { ..., features = ["router", "wasm-split"] }` **y** `dioxus-router = { ..., features = ["wasm-split"] }`; entonces `dx serve --experimental-wasm-split` / `dx bundle --experimental-wasm-split`, y conviene un `SuspenseBoundary` sobre el `Outlet`. Fuente: docs.rs de dioxus-router 0.8.0-alpha.4.

---

## 5. Signals / estado (API exacta en 0.8-alpha.4)

Verificado en `examples/04-managing-state/signals.rs`, `use_memo.rs` y `use_effect.rs` de `main`.

```rust
use dioxus::prelude::*;

fn app() -> Element {
    let mut count = use_signal(|| 0);           // Signal<i32>
    let nombre = use_signal(|| "Ada".to_string());

    let doble = use_memo(move || count() * 2); // Memo<T>, se llama como función

    use_effect(move || {
        println!("count cambió a {count}");
    });

    rsx! {
        h1 { "{count}" }
        button { onclick: move |_| count += 1, "+1" }        // mutación por operador
        button { onclick: move |_| count.set(0), "reset" }    // o .set()
        button { onclick: move |_| nombre.set("x".into()), "cambiar" }
        Child { count: doble }
    }
}

#[component]
fn Child(mut count: ReadSignal<i32>) -> Element {
    rsx! { h1 { "{count}" } }
}
```

**Hechos:**
- `use_signal(|| valor_inicial)` devuelve `Signal<T>`. Se lee con `count()` (call operator) o `count.read()`; se escribe con `count.set(v)`, `count += 1`, `count.toggle()`, y en vectores `saved_values.push(...)` / `.clear()`.
- `Signal<T>` implementa `Into<ReadSignal<T>>`; para props de solo lectura usar `ReadSignal<T>`. Nota textual del ejemplo: «Most signals implement Into<ReadSignal<T>>, making ReadSignal a good default type when building new library components that don't need to modify their values.»
- `use_memo(move || ...)` recalcula solo cuando cambian las signals capturadas; devuelve un valor llamable (`full_name()`). Los memos se pueden componer.
- `use_effect(move || ...)` se ejecuta **después del primer mount** y luego en cada render donde cambien las signals capturadas. Es para efectos secundarios (localStorage, `document.title`, logging), no para derivar valores (para eso `use_memo`).
- También disponibles: `use_future(move || async move { ... })`, `use_resource(move || async move { ... })`, `spawn`, `use_action` (en examples y doc).
- No se usa `cx` ni `Scope` en ninguno de estos hooks.

Fuentes:
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/04-managing-state/signals.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/04-managing-state/use_memo.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/04-managing-state/use_effect.rs

**Cambio 0.6 → 0.7:** `dioxus-signals` y `dioxus-stores` pasaron a re-exportarse desde el core (`dioxus_core::signals`, `dioxus_core::stores` en 0.8-alpha; antes `pub use dioxus_signals as signals`). No cambia el código de usuario que usa el prelude. Los items `use_drop`, `Runtime`, `queue_effect`, `provide_root_context` salieron del prelude.

---

## 6. HTTP desde WASM: Dioxus recomienda `reqwest`, no `gloo-net`

**Hecho primario:** el tutorial oficial «Fetching Data» (0.7) dice textualmente:

> «Dioxus does not provide any built-in utilities for fetching data. Crates like dioxus-query exist, but for this tutorial we'll implement data-fetching from scratch. First, we need to add two new dependencies to our app: **serde** and **reqwest**.»
> `cargo add reqwest --features json`
> `cargo add serde --features derive`

Fuente: https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/tutorial/data_fetching.md

Además, la guía de plataforma web menciona `gloo` como opción para wrappers del browser, **no** como cliente HTTP recomendado: «you can also use the generated wrappers in the web-sys and gloo crates». Fuente: https://dioxuslabs.com/learn/0.7/guides/platforms/web.md

El workspace oficial de Dioxus declara `reqwest = { version = "0.13.5", default-features = false }` y el ejemplo `through_reqwest.rs` usa `reqwest::get(...).await?.json::<User>().await` desde la app. Fuente: https://raw.githubusercontent.com/DioxusLabs/dioxus/main/Cargo.toml y https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/07-fullstack/through_reqwest.rs

### Cargo.toml

```toml
[dependencies]
dioxus = { version = "=0.8.0-alpha.4", features = ["web"] }
serde = { version = "1", features = ["derive"] }
reqwest = { version = "0.13", default-features = false, features = ["json"] }
```

**Importante / no verificado:** la compatibilidad exacta de `reqwest` 0.13 en `wasm32-unknown-unknown` con un conjunto concreto de features (`json` + backend TLS wasm) **no la confirmé** con una compilación real. El tutorial oficial usa `cargo add reqwest --features json` (que con defaults nativos) y el workspace de Dioxus usa `default-features = false` con features `rustls-no-provider, json, blocking` **para el CLI**, no para el cliente wasm. Si la compilación WASM falla por TLS, la salida oficial no especifica el feature wasm exacto: marcar ese punto como pendiente de verificación con `cargo check --target wasm32-unknown-unknown`.

### GET/POST JSON (patrón oficial con async dentro de un handler)

```rust
use dioxus::prelude::*;
use serde::{Deserialize, Serialize};

#[derive(Deserialize, Serialize, Debug)]
struct Tarea {
    id: u32,
    titulo: String,
}

#[component]
fn Tareas() -> Element {
    let mut tareas = use_signal(Vec::<Tarea>::new);

    rsx! {
        button {
            onclick: move |_| async move {
                if let Ok(lista) = reqwest::get("https://api.example.com/tareas")
                    .await.and_then(|r| r.json::<Vec<Tarea>>())
                {
                    tareas.set(lista);
                }
            },
            "Cargar"
        }
        button {
            onclick: move |_| async move {
                let nueva = Tarea { id: 0, titulo: "Nueva".into() };
                if let Ok(creada) = reqwest::Client::new()
                    .post("https://api.example.com/tareas")
                    .json(&nueva)
                    .send()
                    .await
                    .and_then(|r| r.json::<Tarea>())
                {
                    tareas.push(creada);
                }
            },
            "Crear"
        }
        ul { for t in tareas.iter() { li { "{t.titulo}" } } }
    }
}
```

**Hecho verificado:** Dioxus acepta handlers `async` directamente: «Dioxus automatically calls dioxus::spawn on asynchronous closures». Alternativamente `dioxus::spawn(async move { ... })` o `use_resource(move || async move { ... })` para evitar race conditions. Fuente: tutorial de data fetching citado arriba.

---

## 7. Tailwind CSS en una app Dioxus web

**Flujo oficial (guía Tailwind 0.7):**
1. `cargo install dioxus-cli`
2. NPM + Tailwind CLI: https://tailwindcss.com/docs/installation/tailwind-cli
3. Crear `input.css` en la raíz:
   ```css
   @import "tailwindcss";
   @source "./src/**/*.{rs,html,css}";
   ```
4. Enlazar el CSS compilado desde Rust con `asset!` (manganis):
   ```rust
   use dioxus::prelude::*;

   fn app() -> Element {
       rsx! {
           Stylesheet { href: asset!("/assets/tailwind.css") }
           div { class: "text-gray-400 bg-gray-900", "Hola" }
       }
   }
   ```
   O como constante (patrón del repo): `const STYLE: Asset = asset!("/assets/tailwind.css");` y `Stylesheet { href: STYLE }`.
5. Desarrollo: `npx @tailwindcss/cli -i ./input.css -o ./assets/tailwind.css --watch` en un terminal y `dx serve` en otro → http://localhost:8080.

Fuentes:
- https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/guides/utilities/tailwind.md
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/10-integrations/tailwind/src/main.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/03-assets-styling/stylesheet.rs («Placing the Stylesheet anywhere in the tree is fine — it's collected into <head>»)
- Template Web oficial: `input.css`, `tailwind.config.js`, `assets/tailwind.css`, y `Dioxus.toml` con `[web.resource] style = ["/tailwind.css"]`.
  https://api.github.com/repos/DioxusLabs/dioxus-template/contents/Web

**Respuesta directa a la pregunta del enunciado:** la forma oficial **no** es `include_str!` ni un `<link>` escrito a mano en `index.html` (aunque `index.html` personalizado es soportado; debe contener un `div` con `id="main"`). Es **`asset!("/assets/tailwind.css")` + componente `Stylesheet`**, o alternativamente la entrada `style = [...]` en `Dioxus.toml`. `asset!` hace fingerprinting para cache-busting y permite hot-reload del CSS. Las clases se detectan escaneando `src/**/*.rs` mediante `@source`.

---

## 8. Compilación y servicio: flujo oficial

### Flujo oficial con `dx` (recomendado)

```bash
# 1. Instalar CLI (binario prebuilt, recomendado)
curl -sSL https://dioxus.dev/install.sh | bash
# alternativas: cargo binstall dioxus-cli --force ; cargo install dioxus-cli

# 2. Target WASM
rustup toolchain install stable
rustup target add wasm32-unknown-unknown

# 3. Verificar instalación
dx doctor
dx --help

# 4. Crear proyecto
dx new mi-app && cd mi-app
# o, en directorio existente: dx init

# 5. Desarrollar
dx serve                 # sirve en http://localhost:8080
dx serve --hotpatch      # experimental: parchea código Rust en caliente

# 6. Construir / empaquetar
dx build                 # build del proyecto + assets
dx bundle                # build optimizado + empaquetado (avif, compress wasm, minify)
```

Fuentes:
- https://docs.rs/dioxus/0.8.0-alpha.4/dioxus/ (quick start: `curl -fsSL https://dioxuslabs.com/install.sh | bash`, `dx new my-app`, `dx serve --desktop`)
- https://dioxuslabs.com/learn/0.7/getting_started/ (usa `curl -sSL https://dioxus.dev/install.sh | bash`)
- https://dioxuslabs.com/learn/0.7/guides/tools/ → lista de comandos: `new`, `serve`, `bundle`, `build`, `run`, `init`, `doctor`, `print`, `translate`, `fmt`, `check`, `config`, `self-update`, `tools`, `components`.
- https://dioxuslabs.com/learn/0.7/guides/tools/creating.md → `dx new`, clona https://github.com/DioxusLabs/dioxus-template; `dx new --template gh:dioxuslabs/dioxus-template` para template alternativo.
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/packages/dx/Cargo.toml → `[[bin]] name = "dx"`, `package.metadata.binstall`.

### Versiones de `dx` a instalar

```bash
# Estable (recomendado, emparejado con dioxus 0.7.10)
cargo install dioxus-cli --version 0.7.11

# Solo si se usa dioxus =0.8.0-alpha.4
cargo install dioxus-cli --version 0.8.0-alpha.4   # requiere Rust >= 1.93
```

`dx self-update` también existe.

### ¿`cargo build --target wasm32-unknown-unknown` + wasm-bindgen/trunk?

**No es el flujo oficial.** La documentación oficial centraliza todo en `dx` (que internamente usa cargo + wasm-bindgen + su propio bundler de assets). No encontré en las fuentes primarias consultadas ninguna guía que recomiende `trunk` para Dioxus 0.7/0.8. El único uso explícito de `wasm-bindgen` en la doc es el acceso a APIs del browser desde Rust, no el pipeline de build.

Es técnicamente posible compilar con `cargo build --target wasm32-unknown-unknown` y luego `wasm-bindgen`, pero **no verificado** como flujo soportado en 0.8: hay que proveer manualmente `index.html` con `<div id="main">`, el JS glue, y resolver `asset!`/manganis, que están diseñados para el bundler de `dx`. Si se necesita un pipeline ajeno a `dx`, verificar antes con un proyecto mínimo.

### Cambios 0.6 → 0.7/0.8 resumidos (de fuentes primarias)

| Tema | 0.6 | 0.7 / 0.8-alpha |
|---|---|---|
| Crate base | `dioxus-lib` | eliminado; usar `dioxus` directamente |
| `#[server]` por defecto | URL-encoded | **JSON** (0.7); `#[server(protocol = Http<GetUrl, Json>)]` para GET |
|形式 de envío de formularios | `prevent_default` invertía el comportamiento | el submit ocurre por defecto; hay que llamar `e.prevent_default()` |
| Opciones de assets | `ImageAssetOptions::new()` | `AssetOptions::image()` (builder unificado) |
| Prelude | incluía `use_drop`, `Runtime`, `queue_effect`, `provide_root_context` | removidos del prelude; importar explícitamente |
| Axum / wry / server-fn | versiones anteriores | Axum 0.8, wry 0.52, server-fn 0.7 |
| `use_router` | vigente | **deprecado en 0.8-alpha.4** → `use_route` / `use_navigator` |
| Edición Rust | 2021 | 2024 en 0.8-alpha |

Fuente principal del cambio: https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/migration/to_07.md

---

## 9. Resumen ejecutivo para el agente que implemente

1. **No usar 0.8.x «estable»**: no existe. Elegir 0.7.10 (estable, `dx` 0.7.11) o fijar `=0.8.0-alpha.4` en todos los crates + `dx` 0.8.0-alpha.4 (Rust 1.93).
2. `Cargo.toml`: `dioxus = { version = "0.7", features = ["web"] }` (+ `features = ["router"]` si se usa router). No existe feature `dioxus`.
3. `fn main() { dioxus::launch(App) }`, sin `#[wasm_bindgen]`, sin `render`, sin `DioxusApp`.
4. `rsx! { div { "hola" } }` + `#[component] fn X(prop: T) -> Element`. Sin `cx`.
5. Router: `#[derive(Routable, Clone, PartialEq)]`, `#[route("/blog/:id")]`, `Router::<Route>{}`, `Link`, `Outlet`, layouts. Evitar `use_router` en 0.8; usar `use_route`/`use_navigator`.
6. Estado: `use_signal`, `Signal<T>`/`ReadSignal<T>`, `use_memo`, `use_effect` con la API descrita.
7. HTTP: `reqwest` + `serde` (recomendación explícita del tutorial oficial); handlers `async` soportados. Verificar features wasm con un `cargo check --target`.
8. Tailwind: `input.css` → Tailwind CLI → `assets/tailwind.css` → `asset!` + `Stylesheet`. No `include_str!`.
9. Build/serve: `dx new` / `dx init`, `dx serve`, `dx build`, `dx bundle`. No `trunk`.

### Índice de URLs citadas

- https://crates.io/api/v1/crates/dioxus
- https://crates.io/api/v1/crates/dioxus-router
- https://crates.io/api/v1/crates/dioxus-cli
- https://docs.rs/dioxus/0.7.10/dioxus/
- https://docs.rs/dioxus/0.8.0-alpha.4/dioxus/
- https://docs.rs/dioxus-router/0.8.0-alpha.4/dioxus_router/
- https://docs.rs/dioxus-router/0.8.0-alpha.4/dioxus_router/hooks/
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/Cargo.toml
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/packages/dx/Cargo.toml
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/packages/playwright-tests/barebones-template/Cargo.toml
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/packages/playwright-tests/barebones-template/Dioxus.toml
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/06-routing/simple_router.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/04-managing-state/signals.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/04-managing-state/use_memo.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/04-managing-state/use_effect.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/03-assets-styling/stylesheet.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/10-integrations/tailwind/src/main.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/10-integrations/tailwind/Cargo.toml
- https://raw.githubusercontent.com/DioxusLabs/dioxus/main/examples/07-fullstack/through_reqwest.rs
- https://dioxuslabs.com/learn/0.7/getting_started/
- https://dioxuslabs.com/learn/0.7/guides/tools/
- https://dioxuslabs.com/learn/0.7/guides/tools/creating.md (redirect del sitio; fuente cruda abajo)
- https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/guides/tools/creating.md
- https://dioxuslabs.com/learn/0.7/guides/platforms/web.md
- https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/guides/utilities/tailwind.md
- https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/tutorial/data_fetching.md
- https://raw.githubusercontent.com/DioxusLabs/docsite/main/docs-src/0.7/src/migration/to_07.md
- https://api.github.com/repos/DioxusLabs/dioxus-template/contents/Web
- https://raw.githubusercontent.com/DioxusLabs/dioxus-template/main/Web/Cargo.toml
- https://raw.githubusercontent.com/DioxusLabs/dioxus-template/main/Web/src/main.rs
- https://raw.githubusercontent.com/DioxusLabs/dioxus-template/main/Web/Dioxus.toml

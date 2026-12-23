//! Front door Dioxus/WASM de la UI ITSM.
//!
//! ADR-005: entry point propio en Rust. Por ahora solo sirve las rutas ya
//! portadas; el resto permanece en la SPA React hasta que se migren.

mod components;
mod hooks;
mod pages;
mod routes;
mod util;

use dioxus::prelude::*;

const ESTILO: Asset = asset!("/assets/tailwind.css");

fn main() {
    dioxus::launch(App);
}

#[component]
fn App() -> Element {
    rsx! {
        document::Stylesheet { href: ESTILO }
        routes::AppRouter { }
    }
}

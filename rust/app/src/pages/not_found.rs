//! Port de `src/pages/NotFound.tsx`.
//!
//! Diferencia documentada (ADR-006): el original registra el 404 con
//! `console.error` en un `useEffect`. Aquí se usa `tracing::warn!` desde el
//! cuerpo del componente, que es el equivalente estructural en Dioxus. La
//! ruta se obtiene del router en lugar de `useLocation()`.

use crate::components::app_footer::{AppFooter, Variante};
use dioxus::prelude::*;

/// Textos visibles de la pantalla 404, como funciones puras verificables.
pub mod texto {
    pub const CODIGO: &str = "404";
    pub const TITULO: &str = "Oops! Page not found";
    pub const ENLACE: &str = "Return to Home";
    pub const DESTINO: &str = "/";
}

#[component]
pub fn NotFound(resto: Vec<String>) -> Element {
    // Equivalente a `useLocation().pathname` del original. El catch-all
    // `:..resto` captura los segmentos; la ruta completa se obtiene del router.
    let ubicacion = format!("/{}", resto.join("/"));

    #[cfg(target_arch = "wasm32")]
    web_sys::console::error_1(
        &format!("404 Error: User attempted to access non-existent route: {ubicacion}").into(),
    );
    #[cfg(not(target_arch = "wasm32"))]
    tracing::warn!("404 Error: User attempted to access non-existent route: {ubicacion}");

    rsx! {
        div { class: "min-h-screen flex flex-col items-center justify-center bg-gray-100",
            div { class: "text-center flex-1 flex flex-col items-center justify-center",
                h1 { class: "text-4xl font-bold mb-4", "{texto::CODIGO}" }
                p { class: "text-xl text-gray-600 mb-4", "{texto::TITULO}" }
                a { class: "text-blue-500 hover:text-blue-700 underline", href: texto::DESTINO,
                    "{texto::ENLACE}"
                }
            }
            AppFooter { variante: Variante::Publico, clase: None }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::texto;

    #[test]
    fn textos_coinciden_con_el_original() {
        assert_eq!(texto::CODIGO, "404");
        assert_eq!(texto::TITULO, "Oops! Page not found");
        assert_eq!(texto::ENLACE, "Return to Home");
        assert_eq!(texto::DESTINO, "/");
    }
}

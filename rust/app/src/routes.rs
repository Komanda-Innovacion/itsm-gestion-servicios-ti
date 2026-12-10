//! Definición de rutas del piloto. Equivale al `<Routes>` de `src/App.tsx`
//! (ADR-006: mismas rutas y textos visibles).

use crate::pages::not_found::NotFound;
use crate::pages::vitrina::Vitrina;
use dioxus::prelude::*;

#[derive(Clone, Debug, PartialEq, Routable)]
pub enum Route {
    #[route("/")]
    Index {},
    /// Vitrina de primitivas de la ola 4: verificación ADR-006.
    #[route("/vitrina")]
    Vitrina {},
    /// Catch-all: `:..` captura cualquier número de segmentos, equivalente a
    /// la ruta `*` de React Router en `src/App.tsx`.
    #[route("/:..resto")]
    NotFound { resto: Vec<String> },
}

/// Resuelve una ruta como lo haría el router, sin necesitar un DOM.
/// Se usa en tests para demostrar que `/no-existe` cae en `NotFound`.
#[expect(dead_code, reason = "se usa desde los tests de equivalencia de rutas")]
pub fn resolver(ruta: &str) -> Option<Route> {
    ruta.parse::<Route>().ok()
}

/// Pantalla mínima de índice mientras se migran el resto de páginas.
#[component]
fn Index() -> Element {
    // Consumo real de `use_is_mobile` (port de `src/hooks/use-mobile.tsx`):
    // avisa cuando el viewport está por debajo del umbral móvil.
    let movil = crate::hooks::use_is_mobile();

    rsx! {
        main { class: "min-h-screen flex flex-col items-center justify-center gap-2 bg-gray-100",
            h1 { class: "text-2xl font-bold", "Gestión TI" }
            p { class: "text-sm text-gray-600",
                if movil { "Vista móvil (ancho < 768px)" } else { "Vista de escritorio" }
            }
        }
    }
}

/// Enrutador raíz. Todas las rutas no migradas caen en `NotFound`, que es el
/// front door: el original React sigue sirviendo el resto mientras tanto.
#[component]
pub fn AppRouter() -> Element {
    rsx! {
        Router::<Route> { }
    }
}

#[cfg(test)]
mod tests {
    use super::{resolver, Route};

    #[test]
    fn raiz_resuelve_a_indice() {
        assert_eq!(resolver("/"), Some(Route::Index {}));
    }

    #[test]
    fn ruta_inexistente_cae_en_not_found() {
        let ruta = resolver("/no-existe").expect("debe resolver");
        assert!(matches!(ruta, Route::NotFound { .. }));
    }

    #[test]
    fn ruta_anidada_inexistente_cae_en_not_found() {
        let ruta = resolver("/helpdesk/tickets/999").expect("debe resolver");
        assert!(matches!(ruta, Route::NotFound { .. }));
    }
}

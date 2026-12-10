//! Port de `src/components/common/AppFooter.tsx`.
//!
//! ADR-006: se preservan textos visibles y clases Tailwind. El año se calcula
//! con la zona local del navegador, igual que `new Date().getFullYear()`.

use chrono::Datelike;
use dioxus::prelude::*;

/// Variante visual del pie de página, equivalente a `AppFooterProps.variant`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Variante {
    Publico,
    #[expect(
        dead_code,
        reason = "se usa al portar las páginas que montan AppFooter en modo app"
    )]
    App,
}

/// Texto visible del footer, extraído como función pura para poder verificarlo
/// sin un DOM (ADR-006: equivalencia de textos).
pub fn texto_footer(anio: i32) -> String {
    format!("ITSM - Gestión de Servicios de TI | 2018 - {anio}")
}

#[component]
pub fn AppFooter(variante: Variante, clase: Option<String>) -> Element {
    let anio = js_sys_year();
    let texto = texto_footer(anio);
    let clase_extra = clase.unwrap_or_default();

    match variante {
        Variante::Publico => rsx! {
            footer { class: "login-sitefoot {clase_extra}",
                "{texto}"
            }
        },
        Variante::App => rsx! {
            footer { class: "border-t border-border/50 px-4 py-3 text-center text-xs text-muted-foreground {clase_extra}",
                "{texto}"
            }
        },
    }
}

/// Año actual. En WASM se usa `js_sys::Date`; en nativo, `chrono::Local`.
#[cfg(target_arch = "wasm32")]
fn js_sys_year() -> i32 {
    // chrono con `wasmbind` usa `Date` de JS internamente.
    chrono::Local::now().year()
}

#[cfg(not(target_arch = "wasm32"))]
fn js_sys_year() -> i32 {
    chrono::Local::now().year()
}

#[cfg(test)]
mod tests {
    use super::texto_footer;

    #[test]
    fn texto_publico_coincide_con_el_original() {
        assert_eq!(
            texto_footer(2026),
            "ITSM - Gestión de Servicios de TI | 2018 - 2026"
        );
    }

    #[test]
    fn texto_es_estable_para_anios_bisiestos() {
        assert_eq!(texto_footer(2024).contains("2024"), true);
    }
}

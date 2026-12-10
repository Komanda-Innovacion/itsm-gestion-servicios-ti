//! Port de `src/components/ui/skeleton.tsx`.
//!
//! ADR-006: se conserva la animación pulse y la clase base.

use dioxus::prelude::*;

/// Clases base del original.
#[allow(dead_code, reason = "usado en componente Skeleton y tests")]
pub const CLASES_BASE: &str = "animate-pulse rounded-md bg-muted";

#[allow(dead_code, reason = "usado en componente Skeleton y tests")]
pub fn clases_esqueleto(clase: &str) -> String {
    crate::util::utils::cn(&[CLASES_BASE, clase])
}

#[component]
pub fn Skeleton(#[props(default)] clase: String, children: Element) -> Element {
    let clases = clases_esqueleto(&clase);
    rsx! {
        div { class: clases, {children} }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn incluye_clases_base() {
        let clases = clases_esqueleto("");
        assert!(clases.starts_with(CLASES_BASE));
    }

    #[test]
    fn clase_propia_se_anade() {
        assert_eq!(clases_esqueleto("h-4"), format!("{CLASES_BASE} h-4"));
    }

    #[test]
    fn sin_clase_propia_no_deja_espacio() {
        assert!(!clases_esqueleto("").ends_with(' '));
    }
}

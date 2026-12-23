//! Port de `src/components/ui/separator.tsx`.
//!
//! ADR-006: se conservan clases base, orientación y el atributo `decorative`.
//! `forwardRef` no aplica; si se necesita el nodo, se usa `use_ref`.

use dioxus::prelude::*;

/// Clases base del original.
#[allow(dead_code, reason = "usado en componente Separator y tests")]
pub const CLASES_BASE: &str = "shrink-0 bg-border";

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum Orientacion {
    #[default]
    Horizontal,
    #[allow(
        dead_code,
        reason = "no usado aún; reservado para orientación vertical futura"
    )]
    Vertical,
}

impl Orientacion {
    #[allow(dead_code, reason = "usado en función clases_separador")]
    pub fn clases(self) -> &'static str {
        match self {
            Orientacion::Horizontal => "h-[1px] w-full",
            Orientacion::Vertical => "h-full w-[1px]",
        }
    }
}

#[allow(dead_code, reason = "usado en componente Separator")]
pub fn clases_separador(orientacion: Orientacion, clase: &str) -> String {
    crate::util::utils::cva(CLASES_BASE, &[orientacion.clases(), clase])
}

#[component]
pub fn Separator(
    #[props(default)] orientacion: Orientacion,
    #[props(default)] clase: String,
    #[props(default)] decorativo: bool,
    children: Element,
) -> Element {
    let clases = clases_separador(orientacion, &clase);

    // `decorative` en el original pasa al elemento; en HTML nativo se usa
    // `aria-hidden` o `role="separator"`. Aquí lo mantenemos como propiedad.
    let aria_oculto = if decorativo { "true" } else { "false" };

    rsx! {
        hr {
            class: clases,
            role: "separator",
            aria_hidden: aria_oculto,
            {children}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn orientacion_por_defecto_es_horizontal() {
        assert_eq!(Orientacion::default(), Orientacion::Horizontal);
    }

    #[test]
    fn orientacion_horizontal_incluye_h_1px() {
        let clases = clases_separador(Orientacion::Horizontal, "");
        assert!(clases.contains("h-[1px]"));
        assert!(clases.contains("w-full"));
    }

    #[test]
    fn orientacion_vertical_incluye_w_1px() {
        let clases = clases_separador(Orientacion::Vertical, "");
        assert!(clases.contains("h-full"));
        assert!(clases.contains("w-[1px]"));
    }

    #[test]
    fn orientacion_horizontal_no_tiene_vertical() {
        let clases = clases_separador(Orientacion::Horizontal, "");
        assert!(!clases.contains("h-full"));
    }
}

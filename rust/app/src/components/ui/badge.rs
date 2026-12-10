//! Port de `src/components/ui/badge.tsx`.
//!
//! ADR-006: se conservan clases base y las cuatro variantes. `badgeVariants` se
//! exporta como `clases_badge`, función pura verificable sin DOM.

use dioxus::prelude::*;

/// Clases base del original (`badgeVariants`).
#[allow(dead_code, reason = "usado en componente Badge, clases_badge y tests")]
pub const CLASES_BASE: &str = "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2";

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum VarianteBadge {
    #[default]
    Default,
    Secondary,
    Destructive,
    Outline,
}

impl VarianteBadge {
    /// Clases de la variante, igual que el `cva` del original.
    #[allow(dead_code, reason = "usado en clases_badge y tests")]
    pub fn clases(self) -> &'static str {
        match self {
            VarianteBadge::Default => {
                "border-transparent bg-primary text-primary-foreground hover:bg-primary/80"
            }
            VarianteBadge::Secondary => {
                "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80"
            }
            VarianteBadge::Destructive => {
                "border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/80"
            }
            VarianteBadge::Outline => "text-foreground",
        }
    }
}

/// Equivalente a `badgeVariants({ variant, className })`.
#[allow(dead_code, reason = "usado en componente Badge y tests")]
pub fn clases_badge(variante: VarianteBadge, clase: &str) -> String {
    crate::util::utils::cva(CLASES_BASE, &[variante.clases(), clase])
}

#[component]
pub fn Badge(
    #[props(default)] variante: VarianteBadge,
    #[props(default)] clase: String,
    children: Element,
) -> Element {
    let clases = clases_badge(variante, &clase);
    rsx! {
        div { class: clases, {children} }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn variante_por_defecto_es_default() {
        assert_eq!(VarianteBadge::default(), VarianteBadge::Default);
    }

    #[test]
    fn clases_base_se_incluyen_siempre() {
        let clases = clases_badge(VarianteBadge::Outline, "");
        assert!(clases.starts_with(CLASES_BASE));
    }

    #[test]
    fn variantes_del_original() {
        let casos = [
            (
                VarianteBadge::Default,
                "border-transparent bg-primary text-primary-foreground",
            ),
            (
                VarianteBadge::Secondary,
                "border-transparent bg-secondary text-secondary-foreground",
            ),
            (
                VarianteBadge::Destructive,
                "border-transparent bg-destructive text-destructive-foreground",
            ),
            (VarianteBadge::Outline, "text-foreground"),
        ];
        for (variante, esperada) in casos {
            let clases = clases_badge(variante, "");
            assert!(
                clases.contains(esperada),
                "la variante {variante:?} debe contener '{esperada}': {clases}"
            );
        }
    }

    #[test]
    fn clase_propia_se_anade_al_final() {
        assert!(clases_badge(VarianteBadge::Default, "extra").ends_with("extra"));
    }
}

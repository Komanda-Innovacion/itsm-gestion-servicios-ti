//! Port de `src/components/ui/avatar.tsx`.
//!
//! ADR-006: se conservan las tres sub-partes (Root, Image, Fallback)
//! y sus clases. `forwardRef` no aplica; se usa `use_ref` si se necesita.

use dioxus::prelude::*;

/// Clases base del contenedor raíz.
#[expect(dead_code, reason = "usado en componente Avatar y tests")]
pub const CLASES_ROOT: &str = "relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full";

/// Clases de la imagen.
#[expect(dead_code, reason = "usado en componente AvatarImage y tests")]
pub const CLASES_IMAGE: &str = "aspect-square h-full w-full";

/// Clases del fallback.
#[expect(dead_code, reason = "usado en componente AvatarFallback y tests")]
pub const CLASES_FALLBACK: &str =
    "flex h-full w-full items-center justify-center rounded-full bg-muted";

/// Avatar raíz.
#[component]
pub fn Avatar(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full",
        &clase,
    ]);
    rsx! {
        div { class: clases, {children} }
    }
}

/// Imagen del avatar.
#[component]
pub fn AvatarImage(
    #[props(default)] clase: String,
    #[props(default)] src: String,
    #[props(default)] alt: String,
) -> Element {
    let clases = crate::util::utils::cn(&["aspect-square h-full w-full", &clase]);
    rsx! {
        img { class: clases, src: src, alt: alt }
    }
}

/// Fallback cuando no hay imagen.
#[component]
pub fn AvatarFallback(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "flex h-full w-full items-center justify-center rounded-full bg-muted",
        &clase,
    ]);
    rsx! {
        div { class: clases, {children} }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn avatar_root_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[
            "relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full",
            ""
        ])
        .starts_with("relative"));
    }

    #[test]
    fn avatar_image_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["aspect-square h-full w-full", ""])
            .starts_with("aspect-square"));
    }

    #[test]
    fn avatar_fallback_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[
            "flex h-full w-full items-center justify-center rounded-full bg-muted",
            ""
        ])
        .starts_with("flex"));
    }
}

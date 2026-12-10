//! Port de `src/components/ui/label.tsx`.
//!
//! ADR-006: se conservan clases Tailwind y el atributo `for` implícito de
//! `<label>`. El original envuelve `@radix-ui/react-label`, que fija el foco en
//! el control asociado; Dioxus no tiene esa primitiva, así que el `<label>`
//! nativo del navegador cumple la misma función por HTML semántico.

use dioxus::prelude::*;

/// Clases del original (`labelVariants` de class-variance-authority).
pub const CLASES_BASE: &str =
    "text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70";

#[component]
pub fn Label(#[props(default)] class: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_BASE, &class]);
    rsx! {
        label { class: clases, {children} }
    }
}

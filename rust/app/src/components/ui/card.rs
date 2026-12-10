//! Port de `src/components/ui/card.tsx`.
//!
//! ADR-006: se conservan todas las sub-partes (Header, Title, Description,
//! Content, Footer) y sus clases. Cada una es un componente independiente
//! que compone el contenedor `Card`.

use dioxus::prelude::*;

/// Clases base del contenedor principal.
#[allow(dead_code, reason = "usado en componente Card y tests")]
pub const CLASES_CARD: &str = "rounded-lg border bg-card text-card-foreground shadow-sm";

/// Clases de CardHeader.
#[allow(dead_code, reason = "usado en componente CardHeader y tests")]
pub const CLASES_HEADER: &str = "flex flex-col space-y-1.5 p-6";

/// Clases de CardTitle.
#[allow(dead_code, reason = "usado en componente CardTitle y tests")]
pub const CLASES_TITLE: &str = "text-2xl font-semibold leading-none tracking-tight";

/// Clases de CardDescription.
#[allow(dead_code, reason = "usado en componente CardDescription y tests")]
pub const CLASES_DESCRIPTION: &str = "text-sm text-muted-foreground";

/// Clases de CardContent.
#[allow(dead_code, reason = "usado en componente CardContent y tests")]
pub const CLASES_CONTENT: &str = "p-6 pt-0";

/// Clases de CardFooter.
#[allow(dead_code, reason = "usado en componente CardFooter y tests")]
pub const CLASES_FOOTER: &str = "flex items-center p-6 pt-0";

#[component]
pub fn Card(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_CARD, &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

#[component]
pub fn CardHeader(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_HEADER, &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

#[component]
pub fn CardTitle(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_TITLE, &clase]);
    rsx! {
        h3 { class: clases, {children} }
    }
}

#[component]
pub fn CardDescription(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_DESCRIPTION, &clase]);
    rsx! {
        p { class: clases, {children} }
    }
}

#[component]
pub fn CardContent(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_CONTENT, &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

#[component]
pub fn CardFooter(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_FOOTER, &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn card_incluye_clases_base() {
        let clases = crate::util::utils::cn(&[CLASES_CARD, ""]);
        assert!(clases.starts_with(CLASES_CARD));
    }

    #[test]
    fn card_header_incluye_clases_base() {
        let clases = crate::util::utils::cn(&[CLASES_HEADER, ""]);
        assert!(clases.starts_with(CLASES_HEADER));
    }

    #[test]
    fn card_title_incluye_clases_base() {
        let clases = crate::util::utils::cn(&[CLASES_TITLE, ""]);
        assert!(clases.starts_with(CLASES_TITLE));
    }

    #[test]
    fn card_description_incluye_clases_base() {
        let clases = crate::util::utils::cn(&[CLASES_DESCRIPTION, ""]);
        assert!(clases.starts_with(CLASES_DESCRIPTION));
    }

    #[test]
    fn card_content_incluye_clases_base() {
        let clases = crate::util::utils::cn(&[CLASES_CONTENT, ""]);
        assert!(clases.starts_with(CLASES_CONTENT));
    }

    #[test]
    fn card_footer_incluye_clases_base() {
        let clases = crate::util::utils::cn(&[CLASES_FOOTER, ""]);
        assert!(clases.starts_with(CLASES_FOOTER));
    }

    #[test]
    fn clase_propia_se_anade() {
        assert!(crate::util::utils::cn(&[CLASES_CARD, "mi-clase"]).ends_with("mi-clase"));
    }
}

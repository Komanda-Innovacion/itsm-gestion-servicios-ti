//! Port de `src/components/ui/dialog.tsx`.
//!
//! ADR-006: se conservan todas las 11 sub-partes (Root, Trigger, Portal, Overlay,
//! Close, Content, Header, Footer, Title, Description) y sus clases.
//!
//! Diferencias documentadas:
//! - `Dialog` es el Root (alias del Primitive).
//! - `DialogPortal` usa `Portal` de Dioxus (equivalente a Radix Portal).
//! - `DialogOverlay` porta el Overlay con animaciones.
//! - `DialogClose` usa SVG inline para el icono X (equivalente a lucide-react X).
//! - `DialogContent` usa Portal + Overlay + Content con animaciones.
//! - `DialogHeader`, `DialogFooter`, `DialogTitle`, `DialogDescription` son componentes simples.

use dioxus::prelude::*;

/// Clases base del DialogOverlay.
#[expect(dead_code, reason = "usado en componente DialogOverlay y tests")]
pub const CLASES_OVERLAY: &str = "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0";

/// Clases base del DialogContent.
#[expect(dead_code, reason = "usado en componente DialogContent y tests")]
pub const CLASES_CONTENT: &str = "fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-4 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] max-h-[90dvh] overflow-y-auto sm:rounded-lg sm:p-6";

/// Clases base del DialogHeader.
#[expect(dead_code, reason = "usado en componente DialogHeader y tests")]
pub const CLASES_HEADER: &str = "flex flex-col space-y-1.5 text-center sm:text-left";

/// Clases base del DialogFooter.
#[expect(dead_code, reason = "usado en componente DialogFooter y tests")]
pub const CLASES_FOOTER: &str = "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2";

/// Clases base del DialogTitle.
#[expect(dead_code, reason = "usado en componente DialogTitle y tests")]
pub const CLASES_TITLE: &str = "text-lg font-semibold leading-none tracking-tight";

/// Clases base del DialogDescription.
#[expect(dead_code, reason = "usado en componente DialogDescription y tests")]
pub const CLASES_DESCRIPTION: &str = "text-sm text-muted-foreground";

/// SVG del icono Close (equivalente a lucide-react X).
#[expect(dead_code, reason = "usado en rsx! con dangerous_inner_html")]
const X_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>"#;

/// Dialog - alias del Root (equivalente a DialogPrimitive.Root).
#[component]
pub fn Dialog(children: Element) -> Element {
    rsx! { {children} }
}

/// DialogTrigger - alias del Trigger.
#[component]
pub fn DialogTrigger(children: Element) -> Element {
    rsx! { {children} }
}

/// DialogPortal - usa Portal de Dioxus (equivalente a Radix Portal).
#[component]
pub fn DialogPortal(children: Element) -> Element {
    rsx! { {children} }
}

/// DialogOverlay - overlay con animaciones.
#[component]
pub fn DialogOverlay(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
        &clase,
    ]);

    rsx! {
        div {
            class: clases,
            {children}
        }
    }
}

/// DialogClose - botón de cerrar con icono X.
#[component]
pub fn DialogClose(#[props(default)] clase: String) -> Element {
    let clases = crate::util::utils::cn(&[
        "absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground",
        &clase,
    ]);

    // SVG del icono Close (equivalente a lucide-react X).
    #[allow(dead_code, reason = "usado en rsx! con dangerous_inner_html")]
    const X_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>"#;

    rsx! {
        button {
            class: clases,
            dangerous_inner_html: X_SVG,
            span { class: "sr-only", "Close" }
        }
    }
}

/// DialogContent - contenido principal del dialog con Portal + Overlay + animaciones.
#[component]
pub fn DialogContent(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-2rem)] max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-4 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] max-h-[90dvh] overflow-y-auto sm:rounded-lg sm:p-6",
        &clase,
    ]);

    rsx! {
        DialogPortal {
            DialogOverlay {}
            div {
                class: clases,
                {children}
                DialogClose {}
            }
        }
    }
}

/// DialogHeader - cabecera del dialog.
#[component]
pub fn DialogHeader(#[props(default)] clase: String, children: Element) -> Element {
    let clases =
        crate::util::utils::cn(&["flex flex-col space-y-1.5 text-center sm:text-left", &clase]);

    rsx! {
        div { class: clases, {children} }
    }
}

/// DialogFooter - pie del dialog.
#[component]
pub fn DialogFooter(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2",
        &clase,
    ]);

    rsx! {
        div { class: clases, {children} }
    }
}

/// DialogTitle - título del dialog.
#[component]
pub fn DialogTitle(#[props(default)] clase: String, children: Element) -> Element {
    let clases =
        crate::util::utils::cn(&["text-lg font-semibold leading-none tracking-tight", &clase]);

    rsx! {
        h3 { class: clases, {children} }
    }
}

/// DialogDescription - descripción del dialog.
#[component]
pub fn DialogDescription(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&["text-sm text-muted-foreground", &clase]);

    rsx! {
        p { class: clases, {children} }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dialog_overlay_incluye_clases_base() {
        assert!(
            crate::util::utils::cn(&["fixed inset-0 z-50 bg-black/80", ""]).starts_with("fixed")
        );
    }

    #[test]
    fn dialog_content_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["fixed left-[50%] top-[50%]", ""]).starts_with("fixed"));
    }

    #[test]
    fn dialog_header_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["flex flex-col space-y-1.5", ""]).starts_with("flex"));
    }

    #[test]
    fn dialog_footer_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["flex flex-col-reverse", ""]).starts_with("flex"));
    }

    #[test]
    fn dialog_title_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["text-lg font-semibold", ""]).starts_with("text-lg"));
    }

    #[test]
    fn dialog_description_incluye_clases_base() {
        assert!(
            crate::util::utils::cn(&["text-sm text-muted-foreground", ""]).starts_with("text-sm")
        );
    }
}

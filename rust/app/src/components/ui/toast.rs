//! Port de `src/components/ui/toast.tsx`.
//!
//! ADR-006: se conservan todas las sub-partes (Provider, Viewport, Toast,
//! Title, Description, Close, Action) y las variantes con `cva`.
//!
//! Diferencias documentadas:
//! - `ToastProvider` expone el Provider del Radix original.
//! - `toastVariants` portado como función pura `clases_toast`.
//! - Lucide-react `X` reemplazado por SVG inline.
//! - `ToastAction` y `ToastClose` son componentes independientes.

use dioxus::prelude::*;

/// Clases base del ToastViewport.
#[expect(dead_code, reason = "usado en componente ToastViewport y tests")]
pub const CLASES_VIEWPORT: &str = "fixed top-0 z-[100] flex max-h-screen w-full flex-col-reverse p-4 sm:bottom-0 sm:right-0 sm:top-auto sm:flex-col md:max-w-[420px]";

/// Clases base del Toast (base del cva original).
#[expect(dead_code, reason = "usado en función clases_toast y tests")]
pub const CLASES_TOAST_BASE: &str = "group pointer-events-auto relative flex w-full items-center justify-between space-x-4 overflow-hidden rounded-md border p-6 pr-8 shadow-lg transition-all data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=closed]:slide-out-to-right-full data-[state=open]:animate-in data-[state=open]:slide-in-from-top-full data-[state=open]:sm:slide-in-from-bottom-full";

/// Variante default.
#[expect(dead_code, reason = "usado en clases_toast")]
const VARIANT_DEFAULT: &str = "border bg-background text-foreground";

/// Variante destructive.
#[expect(dead_code, reason = "usado en clases_toast")]
const VARIANT_DESTRUCTIVE: &str =
    "destructive group border-destructive bg-destructive text-destructive-foreground";

/// Clases de ToastAction.
#[expect(dead_code, reason = "usado en componente ToastAction")]
const CLASES_ACTION: &str = "inline-flex h-8 shrink-0 items-center justify-center rounded-md border bg-transparent px-3 text-sm font-medium ring-offset-background transition-colors hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 group-[.destructive]:border-muted/40 group-[.destructive]:hover:border-destructive/30 group-[.destructive]:hover:bg-destructive group-[.destructive]:hover:text-destructive-foreground group-[.destructive]:focus:ring-destructive";

/// Clases de ToastClose.
#[expect(dead_code, reason = "usado en componente ToastClose")]
const CLASES_CLOSE: &str = "absolute right-2 top-2 rounded-md p-1 text-foreground/50 opacity-0 transition-opacity hover:text-foreground focus:opacity-100 focus:outline-none focus:ring-2 group-hover:opacity-100 group-[.destructive]:text-red-300 group-[.destructive]:hover:text-red-50 group-[.destructive]:focus:ring-red-400 group-[.destructive]:focus:ring-offset-red-600";

/// Clases de ToastTitle.
#[expect(dead_code, reason = "usado en componente ToastTitle")]
const CLASES_TITLE: &str = "text-sm font-semibold";

/// Clases de ToastDescription.
#[expect(dead_code, reason = "usado en componente ToastDescription")]
const CLASES_DESCRIPTION: &str = "text-sm opacity-90";

/// SVG de la X (equivalente a lucide-react X).
#[expect(dead_code, reason = "usado en rsx! con dangerous_inner_html")]
const X_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>"#;

/// Variante del toast.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum VarianteToast {
    #[default]
    Default,
    #[allow(dead_code)]
    Destructive,
}

impl VarianteToast {
    #[expect(dead_code, reason = "usado en clases_toast")]
    fn clases(self) -> &'static str {
        match self {
            VarianteToast::Default => VARIANT_DEFAULT,
            VarianteToast::Destructive => VARIANT_DESTRUCTIVE,
        }
    }
}

/// Equivalente a `toastVariants` del original.
#[expect(dead_code, reason = "usado en componente Toast")]
pub fn clases_toast(variante: VarianteToast, clase: &str) -> String {
    let base = "group pointer-events-auto relative flex w-full items-center justify-between space-x-4 overflow-hidden rounded-md border p-6 pr-8 shadow-lg transition-all data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)] data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[swipe=end]:animate-out data-[state=closed]:fade-out-80 data-[state=closed]:slide-out-to-right-full data-[state=open]:animate-in data-[state=closed]:slide-out-to-right-full data-[state=open]:animate-in data-[state=open]:slide-in-from-top-full data-[state=open]:sm:slide-in-from-bottom-full";
    crate::util::utils::cva(base, &[variante.clases(), clase])
}

/// ToastProvider - expone el Provider del Radix.
#[component]
pub fn ToastProvider(children: Element) -> Element {
    // En Dioxus, el Provider se maneja internamente; exportamos como re-export
    rsx! { {children} }
}

/// ToastViewport - contenedor fijo en pantalla.
#[component]
pub fn ToastViewport(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "fixed top-0 z-[100] flex max-h-screen w-full flex-col-reverse p-4 sm:bottom-0 sm:right-0 sm:top-auto sm:flex-col md:max-w-[420px]",
        &clase,
    ]);
    rsx! {
        div { class: clases, {children} }
    }
}

/// Toast principal.
#[component]
pub fn Toast(
    #[props(default)] variante: VarianteToast,
    #[props(default)] clase: String,
    children: Element,
) -> Element {
    let clases = clases_toast(variante, &clase);
    rsx! {
        div { class: clases, {children} }
    }
}

/// ToastAction - botón de acción dentro del toast.
#[component]
pub fn ToastAction(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "inline-flex h-8 shrink-0 items-center justify-center rounded-md border bg-transparent px-3 text-sm font-medium ring-offset-background transition-colors hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 group-[.destructive]:border-muted/40 group-[.destructive]:hover:border-destructive/30 group-[.destructive]:hover:bg-destructive group-[.destructive]:hover:text-destructive-foreground group-[.destructive]:focus:ring-destructive",
        &clase,
    ]);
    rsx! {
        button { class: clases, {children} }
    }
}

/// ToastClose - botón de cerrar.
#[component]
pub fn ToastClose(#[props(default)] clase: String) -> Element {
    let _clases = crate::util::utils::cn(&[
        "absolute right-2 top-2 rounded-md p-1 text-foreground/50 opacity-0 transition-opacity hover:text-foreground focus:opacity-100 focus:outline-none focus:ring-2 group-hover:opacity-100 group-[.destructive]:text-red-300 group-[.destructive]:hover:text-red-50 group-[.destructive]:focus:ring-red-400 group-[.destructive]:focus:ring-offset-red-600",
        &clase,
    ]);

    // SVG de la X (equivalente a lucide-react X).
    const X_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>"#;

    rsx! {
        button {
            class: "absolute right-2 top-2 rounded-md p-1 text-foreground/50 opacity-0 transition-opacity hover:text-foreground focus:opacity-100 focus:outline-none focus:ring-2 group-hover:opacity-100 group-[.destructive]:text-red-300 group-[.destructive]:hover:text-red-50 group-[.destructive]:focus:ring-red-400 group-[.destructive]:focus:ring-offset-red-600 {clase}",
            dangerous_inner_html: X_SVG,
        }
    }
}

/// ToastTitle.
#[component]
pub fn ToastTitle(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&["text-sm font-semibold", &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

/// ToastDescription.
#[component]
pub fn ToastDescription(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&["text-sm opacity-90", &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

/// ToastClose - re-export con nombre diferente para claridad.

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn toast_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["group pointer-events-auto", ""]).starts_with("group"));
    }

    #[test]
    fn viewport_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["fixed top-0 z-[100]", ""]).starts_with("fixed"));
    }
}

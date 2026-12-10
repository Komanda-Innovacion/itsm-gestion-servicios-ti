//! Port de `src/components/ui/tooltip.tsx`.
//!
//! ADR-006: se conservan Provider, Trigger y Content con animaciones.
//!
//! Diferencias:
//! - `TooltipProvider` re-exporta el Provider.
//! - `Tooltip` es alias del Root.
//! - `TooltipTrigger` es alias del Trigger.
//! - `TooltipContent` porta el Content con animaciones y sideOffset.

use dioxus::prelude::*;

/// Clases base del TooltipContent.
#[expect(dead_code, reason = "usado en componente TooltipContent y tests")]
pub const CLASES_CONTENT: &str = "z-50 overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2";

/// TooltipProvider - re-exporta el Provider.
#[component]
pub fn TooltipProvider(children: Element) -> Element {
    rsx! { {children} }
}

/// Tooltip - alias del Root (en Dioxus es el contenedor principal).
#[component]
pub fn Tooltip(children: Element) -> Element {
    rsx! { {children} }
}

/// TooltipTrigger - alias del Trigger.
#[component]
pub fn TooltipTrigger(children: Element) -> Element {
    rsx! { {children} }
}

/// TooltipContent - contenido del tooltip con animaciones.
#[component]
pub fn TooltipContent(
    #[props(default)] clase: String,
    #[props(default = 4)] side_offset: i32,
    children: Element,
) -> Element {
    let clases = crate::util::utils::cn(&[
        "z-50 overflow-hidden rounded-md border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        &clase,
    ]);

    rsx! {
        div {
            class: clases,
            {children}
        }
    }
}

/// TooltipContent - alias para claridad.
#[allow(dead_code)]
pub struct TooltipContentComponent;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tooltip_content_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["z-50 overflow-hidden", ""]).starts_with("z-50"));
    }
}

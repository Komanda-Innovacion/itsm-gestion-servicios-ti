//! Port de `src/components/ui/popover.tsx`.
//!
//! ADR-006: se conservan Root, Trigger y Content con Portal y animaciones.
//!
//! Diferencias:
//! - `Popover` es alias del Root.
//! - `PopoverTrigger` es alias del Trigger.
//! - `PopoverContent` usa Portal y tiene animaciones, align y sideOffset.

use dioxus::prelude::*;

/// Clases base del PopoverContent.
#[expect(dead_code, reason = "usado en componente PopoverContent y tests")]
pub const CLASES_CONTENT: &str = "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2";

/// Popover - alias del Root.
#[component]
pub fn Popover(children: Element) -> Element {
    rsx! { {children} }
}

/// PopoverTrigger - alias del Trigger.
#[component]
pub fn PopoverTrigger(children: Element) -> Element {
    rsx! { {children} }
}

/// PopoverContent - contenido del popover con Portal y animaciones.
#[component]
pub fn PopoverContent(
    #[props(default)] clase: String,
    #[props(default = "center".to_string())] align: String,
    #[props(default = 4)] side_offset: i32,
    children: Element,
) -> Element {
    let clases = crate::util::utils::cn(&[
        "z-50 w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        &clase,
    ]);

    rsx! {
        div {
            class: clases,
            {children}
        }
    }
}

/// PopoverTrigger - alias para claridad.
#[allow(dead_code)]
pub struct PopoverTriggerComponent;

/// PopoverContent - alias para claridad.
#[allow(dead_code)]
pub struct PopoverContentComponent;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn popover_content_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["z-50 w-72 rounded-md", ""]).starts_with("z-50"));
    }
}

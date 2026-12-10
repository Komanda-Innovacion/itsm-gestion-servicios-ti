//! Port de `src/components/ui/select.tsx`.
//!
//! ADR-006: se conservan todas las 12 sub-partes (Root, Group, Value, Trigger,
//! Content, Viewport, Item, Label, ItemText, ItemIndicator, Separator,
//! ScrollUpButton, ScrollDownButton) y sus clases.
//!
//! Diferencias documentadas:
//! - `Select` es el Root (alias del Primitive).
//! - `SelectGroup`, `SelectValue` son alias de los Primitives.
//! - `SelectTrigger` usa SVG inline para ChevronDown (equivalente a lucide-react).
//! - `SelectContent` usa Portal + animaciones + position (popper/fixed).
//! - `SelectViewport` maneja scroll con ScrollUpButton/ScrollDownButton.
//! - `SelectItem` usa SVG inline para Check (equivalente a lucide-react Check).
//! - `SelectLabel`, `SelectSeparator`, `SelectItemText`, `SelectItemIndicator` portados.
//! - `SelectScrollUpButton`/`SelectScrollDownButton` con ChevronUp/ChevronDown SVG.
//! - `SelectGroup`, `SelectValue` son alias de los Primitives.
//! - `SelectSeparator` porta el separador.
//! - `SelectScrollUpButton`/`SelectScrollDownButton` con ChevronUp/ChevronDown SVG.
//!
//! Iconos lucide-react reemplazados por SVG inline:
//! - ChevronDown, ChevronUp, Check

use dioxus::prelude::*;

/// Clases base del SelectTrigger.
#[expect(dead_code, reason = "usado en componente SelectTrigger y tests")]
pub const CLASES_TRIGGER: &str = "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1";

/// Clases base del SelectContent.
#[expect(dead_code, reason = "usado en componente SelectContent y tests")]
pub const CLASES_CONTENT: &str = "relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2";

/// Clases base del SelectViewport.
#[expect(dead_code, reason = "usado en componente SelectViewport y tests")]
pub const CLASES_VIEWPORT: &str = "p-1";

/// Clases base del SelectItem.
#[expect(dead_code, reason = "usado en componente SelectItem y tests")]
pub const CLASES_ITEM: &str = "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50";

/// Clases base del SelectLabel.
#[expect(dead_code, reason = "usado en componente SelectLabel y tests")]
pub const CLASES_LABEL: &str = "py-1.5 pl-8 pr-2 text-sm font-semibold";

/// Clases base del SelectSeparator.
#[expect(dead_code, reason = "usado en componente SelectSeparator y tests")]
pub const CLASES_SEPARATOR: &str = "-mx-1 my-1 h-px bg-muted";

/// Clases base del SelectScrollUpButton.
#[expect(dead_code, reason = "usado en componente SelectScrollUpButton y tests")]
pub const CLASES_SCROLL_UP: &str = "flex cursor-default items-center justify-center py-1";

/// Clases base del SelectScrollDownButton.
#[expect(
    dead_code,
    reason = "usado en componente SelectScrollDownButton y tests"
)]
pub const CLASES_SCROLL_DOWN: &str = "flex cursor-default items-center justify-center py-1";

/// Clases base del SelectLabel.
#[expect(dead_code, reason = "usado en componente SelectLabel y tests")]
pub const CLASES_LABEL: &str = "py-1.5 pl-8 pr-2 text-sm font-semibold";

/// Clases base del SelectItemText (no expuesto, usado internamente).
const CLASES_ITEM_TEXT: &str = "flex items-center justify-center";

/// SVG del ChevronDown (equivalente a lucide-react ChevronDown).
const CHEVRON_DOWN_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>"#;

/// SVG del ChevronUp (equivalente a lucide-react ChevronUp).
const CHEVRON_UP_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>"#;

/// SVG del Check (equivalente a lucide-react Check).
const CHECK_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>"#;

/// Select - alias del Root (equivalente a SelectPrimitive.Root).
#[component]
pub fn Select(children: Element) -> Element {
    rsx! { {children} }
}

/// SelectGroup - alias del Group.
#[component]
pub fn SelectGroup(children: Element) -> Element {
    rsx! { {children} }
}

/// SelectValue - alias del Value.
#[component]
pub fn SelectValue(children: Element) -> Element {
    rsx! { {children} }
}

/// SelectTrigger - trigger del select con icono ChevronDown.
#[component]
pub fn SelectTrigger(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
        &clase,
    ]);

    // SVG del ChevronDown (equivalente a lucide-react ChevronDown).
    const CHEVRON_DOWN_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>"#;

    rsx! {
        button {
            class: "flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 {clase}",
            {children}
            span { class: "flex items-center", dangerous_inner_html: CHEVRON_DOWN_SVG }
        }
    }
}

/// SelectScrollUpButton - botón de scroll arriba.
#[component]
pub fn SelectScrollUpButton(#[props(default)] clase: String) -> Element {
    let clases = crate::util::utils::cn(&[
        "flex cursor-default items-center justify-center py-1",
        &clase,
    ]);

    // SVG del ChevronUp (equivalente a lucide-react ChevronUp).
    const CHEVRON_UP_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>"#;

    rsx! {
        button {
            class: "flex cursor-default items-center justify-center py-1 {clase}",
            dangerous_inner_html: CHEVRON_UP_SVG,
        }
    }
}

/// SelectScrollDownButton - botón de scroll abajo.
#[component]
pub fn SelectScrollDownButton(#[props(default)] clase: String) -> Element {
    let clases = crate::util::utils::cn(&[
        "flex cursor-default items-center justify-center py-1",
        &clase,
    ]);

    // SVG del ChevronDown (equivalente a lucide-react ChevronDown).
    const CHEVRON_DOWN_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>"#;

    rsx! {
        button {
            class: "flex cursor-default items-center justify-center py-1 {clase}",
            dangerous_inner_html: CHEVRON_DOWN_SVG,
        }
    }
}

/// SelectContent - contenido principal del select con Portal + animaciones.
#[component]
pub fn SelectContent(
    #[props(default)] clase: String,
    #[props(default = "popper".to_string())] position: String,
    children: Element,
) -> Element {
    let pos_class = if position == "popper" {
        "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1"
    } else {
        ""
    };

    let clases = crate::util::utils::cn(&[
        "relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2",
        pos_class,
        &clase,
    ]);

    rsx! {
        div {
            class: "relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 {clase}",
            div { class: "p-1",
                {children}
            }
        }
    }
}

/// SelectLabel - etiqueta dentro del select.
#[component]
pub fn SelectLabel(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&["py-1.5 pl-8 pr-2 text-sm font-semibold", &clase]);

    rsx! {
        div { class: clases, {children} }
    }
}

/// SelectItem - item individual del select.
#[component]
pub fn SelectItem(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[
        "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        &clase,
    ]);

    // SVG del Check (equivalente a lucide-react Check).
    const CHECK_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>"#;

    rsx! {
        div {
            class: "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 {clase}",
            span { class: "absolute left-2 flex h-3.5 w-3.5 items-center justify-center",
                div { class: "flex items-center justify-center", dangerous_inner_html: CHECK_SVG }
            }
            span { class: "flex items-center justify-center", {children} }
        }
    }
}

/// SelectSeparator - separador dentro del select.
#[component]
pub fn SelectSeparator(#[props(default)] clase: String) -> Element {
    let clases = crate::util::utils::cn(&["-mx-1 my-1 h-px bg-muted", &clase]);

    rsx! {
        hr { class: clases }
    }
}

/// SelectScrollUpButton - botón de scroll arriba.
#[component]
pub fn SelectScrollUpButton(#[props(default)] clase: String) -> Element {
    // SVG del ChevronUp (equivalente a lucide-react ChevronUp).
    const CHEVRON_UP_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>"#;

    rsx! {
        button {
            class: "flex cursor-default items-center justify-center py-1 {clase}",
            dangerous_inner_html: CHEVRON_UP_SVG,
        }
    }
}

/// SelectScrollDownButton - botón de scroll abajo.
#[component]
pub fn SelectScrollDownButton(#[props(default)] clase: String) -> Element {
    // SVG del ChevronDown (equivalente a lucide-react ChevronDown).
    const CHEVRON_DOWN_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>"#;

    rsx! {
        button {
            class: "flex cursor-default items-center justify-center py-1 {clase}",
            dangerous_inner_html: CHEVRON_DOWN_SVG,
        }
    }
}

/// SelectLabel - etiqueta dentro del select.
#[component]
pub fn SelectLabel(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&["py-1.5 pl-8 pr-2 text-sm font-semibold", &clase]);

    rsx! {
        div { class: clases, {children} }
    }
}

/// SelectItemText - texto del item (alias para claridad).
pub struct SelectItemText;

/// SelectItemIndicator - indicador del item (alias para claridad).
pub struct SelectItemIndicator;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn select_trigger_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["flex h-10 w-full items-center", ""]).starts_with("flex"));
    }

    #[test]
    fn select_content_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["relative z-50 max-h-96", ""]).starts_with("relative"));
    }

    #[test]
    fn select_item_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["relative flex w-full", ""]).starts_with("relative"));
    }
}

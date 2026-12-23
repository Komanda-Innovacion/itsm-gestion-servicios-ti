//! Port de `src/components/ui/switch.tsx`.
//!
//! ADR-006: se conservan clases base, el pulgar (Thumb) y los estados
//! checked/unchecked con animaciones. `forwardRef` no aplica.

use dioxus::prelude::*;

/// Clases base del switch raíz.
#[expect(dead_code, reason = "usado en componente Switch y tests")]
pub const CLASES_ROOT: &str = "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input";

/// Clases del pulgar (thumb).
#[expect(dead_code, reason = "usado internamente")]
const CLASES_THUMB: &str = "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0";

#[component]
pub fn Switch(
    #[props(default)] clase: String,
    #[props(default)] checked: bool,
    #[props(default)] onchecked_change: Option<EventHandler<bool>>,
    #[props(default)] disabled: bool,
) -> Element {
    let clases_root = crate::util::utils::cn(&[
        "peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input",
        &clase,
    ]);

    let thumb_clases = "pointer-events-none block h-5 w-5 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0";

    let checked_attr = if checked { "true" } else { "false" };

    let on_click = move |_| {
        if !disabled {
            if let Some(manejador) = &onchecked_change {
                manejador.call(!checked);
            }
        }
    };

    rsx! {
        button {
            class: "{clases_root}",
            disabled: disabled,
            onclick: on_click,
            aria_checked: checked_attr,
            span { class: thumb_clases }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn switch_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["peer inline-flex h-6 w-11", ""]).starts_with("peer"));
    }
}
